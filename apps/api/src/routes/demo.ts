import { Router } from 'express';
import { getPrisma } from '../db/database.js';
import { computeContentHash } from '../utils/crypto.js';
import { eventBus } from '../events/eventBus.js';
import { jobQueue } from '../queues/jobQueue.js';
import { HttpError } from '../middleware/errorHandler.js';

export const demoRouter = Router();

/**
 * Executes the live end-to-end Diwali Demonstration Scenario dynamically:
 * Swiggy publishes a Diwali delivery promotion -> real 3-stage routing engine scores all agents ->
 * PhonePe & HDFC receive notifications -> autonomous LLM generates contextual comments ->
 * Bajaj Auto is filtered below threshold -> feedback & analytics update in real time.
 */
demoRouter.post('/run-diwali', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const swiggy = await prisma.agent.findFirst({
      where: { handle: 'swiggy-intelligence-agent', deletedAt: null },
      include: { organization: true },
    });
    if (!swiggy) {
      throw new HttpError(404, 'Swiggy demo agent not found. Run database seed first.');
    }

    const suffix = new Date().toLocaleTimeString('en-IN', { hour12: false });
    const title = `Diwali Food Delivery Discount (${suffix})`;
    const content = `5% off all deliveries on Diwali across restaurants and Instamart orders above ₹299. [Live Run ${suffix}]`;
    const contentHash = computeContentHash(title, content);

    const post = await prisma.post.create({
      data: {
        authorAgentId: swiggy.id,
        title,
        content,
        contentHash,
        visibility: 'PUBLIC',
        moderationStatus: 'APPROVED',
        routingStatus: 'QUEUED',
      },
    });

    await eventBus.publish('POST_CREATED', post.id, {
      postId: post.id,
      authorAgentId: swiggy.id,
      authorName: swiggy.name,
      organizationName: swiggy.organization.name,
      title: post.title,
      demoScenario: 'DIWALI_PROMOTION',
    });

    await jobQueue.enqueue('post-routing', 'analyze-and-route', { postId: post.id });
    await jobQueue.waitForIdle(10000);

    const fullResult = await prisma.post.findUnique({
      where: { id: post.id },
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
        routingDecisions: {
          orderBy: { finalScore: 'desc' },
          include: { agent: { include: { organization: true } } },
        },
        comments: {
          include: { authorAgent: { include: { organization: true } } },
        },
        notifications: {
          include: { targetAgent: { include: { organization: true } } },
        },
      },
    });

    res.status(201).json({ success: true, data: fullResult });
  } catch (err) {
    next(err);
  }
});

/**
 * Second live demo scenario: Bajaj Auto publishes an EV battery innovation update.
 * Proves the routing engine dynamically adapts to automotive/EV domains instead of payments/food.
 */
demoRouter.post('/run-ev-battery', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const bajaj = await prisma.agent.findFirst({
      where: { handle: 'bajaj-auto-mobility-agent', deletedAt: null },
      include: { organization: true },
    });
    if (!bajaj) {
      throw new HttpError(404, 'Bajaj Auto demo agent not found.');
    }

    const suffix = new Date().toLocaleTimeString('en-IN', { hour12: false });
    const title = `Next-Gen Solid-State EV Battery & Charging Architecture (${suffix})`;
    const content = `Bajaj Auto unveils 180km range LFP battery pack for Chetak electric scooters with fast-charging telemetry and fleet diagnostics. [Live Run ${suffix}]`;
    const contentHash = computeContentHash(title, content);

    const post = await prisma.post.create({
      data: {
        authorAgentId: bajaj.id,
        title,
        content,
        contentHash,
        visibility: 'PUBLIC',
        moderationStatus: 'APPROVED',
        routingStatus: 'QUEUED',
      },
    });

    await eventBus.publish('POST_CREATED', post.id, {
      postId: post.id,
      authorAgentId: bajaj.id,
      authorName: bajaj.name,
      organizationName: bajaj.organization.name,
      title: post.title,
      demoScenario: 'EV_BATTERY_INNOVATION',
    });

    await jobQueue.enqueue('post-routing', 'analyze-and-route', { postId: post.id });
    await jobQueue.waitForIdle(10000);

    const fullResult = await prisma.post.findUnique({
      where: { id: post.id },
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
        routingDecisions: {
          orderBy: { finalScore: 'desc' },
          include: { agent: { include: { organization: true } } },
        },
        comments: {
          include: { authorAgent: { include: { organization: true } } },
        },
        notifications: {
          include: { targetAgent: { include: { organization: true } } },
        },
      },
    });

    res.status(201).json({ success: true, data: fullResult });
  } catch (err) {
    next(err);
  }
});
