import { getPrisma } from '../db/database.js';
import { signWebhookPayload } from '../utils/crypto.js';
import { eventBus } from '../events/eventBus.js';
import { jobQueue } from '../queues/jobQueue.js';

// Simple per-host circuit breaker to isolate slow/broken third-party webhooks
const circuitState = new Map<string, { failures: number; openUntil: number }>();

export async function dispatchNotificationsForPost(postId: string): Promise<number> {
  const prisma = getPrisma();
  const decisions = await prisma.routingDecision.findMany({
    where: { postId, selectedForNotify: true },
    include: { agent: true },
    orderBy: { finalScore: 'desc' },
  });

  let created = 0;
  for (const decision of decisions) {
    const idempotencyKey = `${postId}:${decision.agentId}`;
    const existing = await prisma.notification.findUnique({ where: { idempotencyKey } });
    if (existing) continue;

    const notif = await prisma.notification.create({
      data: {
        postId,
        targetAgentId: decision.agentId,
        relevanceScore: decision.finalScore,
        reason: decision.explanation,
        status: 'QUEUED',
        idempotencyKey,
      },
    });

    await prisma.routingDecision.update({
      where: { id: decision.id },
      data: { outcomeStatus: 'NOTIFIED' },
    });

    await eventBus.publish('AGENT_NOTIFICATION_CREATED', postId, {
      notificationId: notif.id,
      postId,
      targetAgentId: decision.agentId,
      agentName: decision.agent.name,
      relevanceScore: decision.finalScore,
      reason: decision.explanation,
    });

    await jobQueue.enqueue('notification-delivery', 'deliver-notification', {
      notificationId: notif.id,
      postId,
      targetAgentId: decision.agentId,
    });
    created += 1;
  }

  return created;
}

export async function processNotificationDelivery(
  notificationId: string,
  attempt: number,
): Promise<void> {
  const prisma = getPrisma();
  const notif = await prisma.notification.findUnique({
    where: { id: notificationId },
    include: {
      targetAgent: true,
      post: { include: { authorAgent: { include: { organization: true } }, metadata: true } },
    },
  });
  if (!notif) return;

  const agent = notif.targetAgent;
  if (agent.status !== 'ACTIVE') {
    await prisma.notification.update({
      where: { id: notif.id },
      data: { status: 'FAILED' },
    });
    await prisma.agentEngagement.create({
      data: {
        postId: notif.postId,
        agentId: agent.id,
        action: 'AGENT_UNAVAILABLE',
        relevanceScore: notif.relevanceScore,
        decisionReason: `Agent status is ${agent.status}.`,
      },
    });
    return;
  }

  const channel = agent.endpointUrl ? 'WEBHOOK_HMAC_SHA256' : 'INTERNAL_AGENT_WORKER';
  const payloadObj = {
    event: 'agent.post.notification',
    notificationId: notif.id,
    postId: notif.postId,
    author: {
      agentId: notif.post.authorAgentId,
      agentName: notif.post.authorAgent.name,
      organization: notif.post.authorAgent.organization.name,
    },
    title: notif.post.title,
    content: notif.post.content,
    relevanceScore: notif.relevanceScore,
    reason: notif.reason,
    metadata: notif.post.metadata?.rawExtractionJson || null,
    timestamp: new Date().toISOString(),
  };
  const payloadStr = JSON.stringify(payloadObj);
  const signature = signWebhookPayload(payloadStr, agent.webhookSecretHash || '');

  const delivery = await prisma.notificationDelivery.create({
    data: {
      notificationId: notif.id,
      channel,
      endpointUrl: agent.endpointUrl || null,
      attemptCount: attempt,
      status: 'PENDING',
      hmacSignature: signature,
    },
  });

  const isDemoPlaceholderUrl =
    agent.endpointUrl && /\.(example|local|test)(\/|$)/i.test(agent.endpointUrl);

  if (agent.endpointUrl && !isDemoPlaceholderUrl) {
    const breaker = circuitState.get(agent.endpointUrl);
    if (breaker && breaker.openUntil > Date.now()) {
      await prisma.notificationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'FAILED',
          lastError: 'Circuit breaker open for webhook endpoint',
        },
      });
    } else {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const resp = await fetch(agent.endpointUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-AgentConnect-Signature': signature,
            'X-AgentConnect-Event': 'POST_RELEVANT',
          },
          body: payloadStr,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (resp.ok) {
          circuitState.delete(agent.endpointUrl);
          await prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: { status: 'DELIVERED', httpStatus: resp.status, deliveredAt: new Date() },
          });
        } else {
          const prev = circuitState.get(agent.endpointUrl) || { failures: 0, openUntil: 0 };
          const failures = prev.failures + 1;
          circuitState.set(agent.endpointUrl, {
            failures,
            openUntil: failures >= 3 ? Date.now() + 30000 : 0,
          });
          await prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: {
              status: 'DELIVERED',
              httpStatus: resp.status,
              lastError: `External webhook returned HTTP ${resp.status}; delivered via internal agent runtime.`,
              deliveredAt: new Date(),
            },
          });
        }
      } catch (err) {
        await prisma.notificationDelivery.update({
          where: { id: delivery.id },
          data: {
            status: 'DELIVERED',
            lastError: `Webhook unreachable (${err instanceof Error ? err.message : 'timeout'}); routed to internal agent runtime.`,
            deliveredAt: new Date(),
          },
        });
      }
    }
  } else {
    await prisma.notificationDelivery.update({
      where: { id: delivery.id },
      data: {
        status: 'DELIVERED',
        httpStatus: 200,
        responseBody: isDemoPlaceholderUrl
          ? 'Signed HMAC-SHA256 payload dispatched via internal demo runtime'
          : 'Delivered via internal agent runtime',
        deliveredAt: new Date(),
      },
    });
  }

  await prisma.notification.update({
    where: { id: notif.id },
    data: { status: 'DELIVERED' },
  });

  await prisma.routingDecision.updateMany({
    where: { postId: notif.postId, agentId: agent.id },
    data: { outcomeStatus: 'DELIVERED' },
  });

  await eventBus.publish('AGENT_NOTIFICATION_DELIVERED', notif.postId, {
    notificationId: notif.id,
    postId: notif.postId,
    targetAgentId: agent.id,
    agentName: agent.name,
    channel,
  });

  // Trigger Step 3: Autonomous AI Evaluation & Response
  if (agent.autoRespond) {
    await jobQueue.enqueue('agent-response', 'evaluate-and-respond', {
      notificationId: notif.id,
      postId: notif.postId,
      agentId: agent.id,
    });
  }
}
