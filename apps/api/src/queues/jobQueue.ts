import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { config } from '../config/env.js';
import { getPrisma } from '../db/database.js';

export type QueueName = 'post-routing' | 'notification-delivery' | 'agent-response' | 'feedback-learning';

export type JobHandler<T = Record<string, unknown>> = (payload: T, attempt: number) => Promise<void>;

interface RegisteredHandler {
  handler: JobHandler<Record<string, unknown>>;
  concurrency: number;
}

class DistributedJobQueue {
  private handlers = new Map<QueueName, RegisteredHandler>();
  private bullQueues = new Map<QueueName, Queue>();
  private bullWorkers = new Map<QueueName, Worker>();
  private redisConn: Redis | null = null;
  private embeddedTimer: NodeJS.Timeout | null = null;
  private embeddedProcessing = false;
  private activeEmbeddedJobs = 0;

  registerHandler<T = Record<string, unknown>>(
    queueName: QueueName,
    handler: JobHandler<T>,
    concurrency = 4,
  ): void {
    this.handlers.set(queueName, {
      handler: handler as JobHandler<Record<string, unknown>>,
      concurrency,
    });
  }

  async start(): Promise<void> {
    if (config.queueDriver === 'redis') {
      this.redisConn = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
      for (const [queueName, { handler, concurrency }] of this.handlers.entries()) {
        const queue = new Queue(queueName, { connection: this.redisConn });
        const worker = new Worker(
          queueName,
          async (job: Job) => {
            await handler(job.data as Record<string, unknown>, job.attemptsMade + 1);
          },
          {
            connection: this.redisConn,
            concurrency,
          },
        );
        this.bullQueues.set(queueName, queue);
        this.bullWorkers.set(queueName, worker);
      }
      console.log('[Queue] Started BullMQ + Redis workers');
      return;
    }

    if (!this.embeddedTimer) {
      this.embeddedTimer = setInterval(() => {
        void this.drainEmbeddedBatch();
      }, 150);
    }
    console.log('[Queue] Started PostgreSQL-backed embedded async workers');
  }

  async enqueue(
    queueName: QueueName,
    jobName: string,
    payload: Record<string, unknown>,
    maxAttempts = 3,
  ): Promise<string> {
    if (config.queueDriver === 'redis') {
      const queue = this.bullQueues.get(queueName);
      if (queue) {
        const job = await queue.add(jobName, payload, {
          attempts: maxAttempts,
          backoff: { type: 'exponential', delay: 400 },
          removeOnComplete: 200,
          removeOnFail: 500,
        });
        return job.id || jobName;
      }
    }

    const prisma = getPrisma();
    const job = await prisma.queueJob.create({
      data: {
        queueName,
        jobName,
        payload: payload as object,
        status: 'WAITING',
        maxAttempts,
      },
    });

    // Kick immediate async processing without blocking caller
    setImmediate(() => {
      void this.drainEmbeddedBatch();
    });

    return job.id;
  }

  async drainEmbeddedBatch(): Promise<void> {
    if (this.embeddedProcessing || config.queueDriver === 'redis') return;
    this.embeddedProcessing = true;
    try {
      const prisma = getPrisma();
      const now = new Date();
      const jobs = await prisma.queueJob.findMany({
        where: {
          status: { in: ['WAITING', 'RETRYING'] },
          runAfter: { lte: now },
        },
        orderBy: { createdAt: 'asc' },
        take: 1,
      });

      await Promise.all(
        jobs.map(async (job) => {
          const reg = this.handlers.get(job.queueName as QueueName);
          if (!reg) return;

          // Optimistic claim
          const claimed = await prisma.queueJob.updateMany({
            where: { id: job.id, status: job.status },
            data: { status: 'ACTIVE', lockedAt: new Date(), attempts: { increment: 1 } },
          });
          if (claimed.count === 0) return;

          this.activeEmbeddedJobs += 1;
          try {
            await reg.handler(job.payload as Record<string, unknown>, job.attempts + 1);
            await prisma.queueJob.update({
              where: { id: job.id },
              data: { status: 'COMPLETED', completedAt: new Date(), lastError: null },
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const nextAttempts = job.attempts + 1;
            if (nextAttempts >= job.maxAttempts) {
              await prisma.queueJob.update({
                where: { id: job.id },
                data: { status: 'DEAD_LETTERED', lastError: msg },
              });
            } else {
              const delayMs = Math.pow(2, nextAttempts) * 400;
              await prisma.queueJob.update({
                where: { id: job.id },
                data: {
                  status: 'RETRYING',
                  lastError: msg,
                  runAfter: new Date(Date.now() + delayMs),
                },
              });
            }
          } finally {
            this.activeEmbeddedJobs -= 1;
          }
        }),
      );
    } catch {
      // Ignore transient errors if DB is shutting down
    } finally {
      this.embeddedProcessing = false;
    }
  }

  /**
   * Waits until embedded queue has drained all pending/active jobs (useful for tests & demo trigger).
   */
  async waitForIdle(timeoutMs = 10000): Promise<void> {
    if (config.queueDriver === 'redis') return;
    const start = Date.now();
    const prisma = getPrisma();
    while (Date.now() - start < timeoutMs) {
      await this.drainEmbeddedBatch();
      const pending = await prisma.queueJob.count({
        where: { status: { in: ['WAITING', 'ACTIVE', 'RETRYING'] } },
      });
      if (pending === 0 && this.activeEmbeddedJobs === 0) return;
      await new Promise((r) => setTimeout(r, 80));
    }
  }

  async getStats() {
    const prisma = getPrisma();
    const [waiting, active, completed, retrying, deadLettered] = await Promise.all([
      prisma.queueJob.count({ where: { status: 'WAITING' } }),
      prisma.queueJob.count({ where: { status: 'ACTIVE' } }),
      prisma.queueJob.count({ where: { status: 'COMPLETED' } }),
      prisma.queueJob.count({ where: { status: 'RETRYING' } }),
      prisma.queueJob.count({ where: { status: 'DEAD_LETTERED' } }),
    ]);
    return {
      driver: config.queueDriver,
      waiting,
      active,
      completed,
      retrying,
      deadLettered,
    };
  }

  async stop(): Promise<void> {
    if (this.embeddedTimer) {
      clearInterval(this.embeddedTimer);
      this.embeddedTimer = null;
    }
    for (const worker of this.bullWorkers.values()) {
      await worker.close();
    }
    for (const queue of this.bullQueues.values()) {
      await queue.close();
    }
    if (this.redisConn) {
      await this.redisConn.quit();
      this.redisConn = null;
    }
  }
}

export const jobQueue = new DistributedJobQueue();
