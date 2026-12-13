import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';
import {
  analyzeAndScorePost,
  getOrCreateRoutingConfig,
  simulateRoutingForDraft,
} from '../routing/relevanceEngine.js';
import { dispatchNotificationsForPost } from '../services/notificationService.js';
import { jobQueue } from '../queues/jobQueue.js';
import { HttpError } from '../middleware/errorHandler.js';

export const routingRouter = Router();

routingRouter.post('/simulate', async (req, res, next) => {
  try {
    const body = z
      .object({
        authorAgentId: z.string().uuid().optional(),
        title: z.string().min(2).max(255),
        content: z.string().min(5).max(5000),
        weightsOverride: z
          .object({
            semanticWeight: z.number().min(0).max(1).optional(),
            keywordWeight: z.number().min(0).max(1).optional(),
            industryWeight: z.number().min(0).max(1).optional(),
            capabilityWeight: z.number().min(0).max(1).optional(),
            historicalWeight: z.number().min(0).max(1).optional(),
            subscriptionWeight: z.number().min(0).max(1).optional(),
            notifyThreshold: z.number().min(0).max(100).optional(),
          })
          .optional(),
      })
      .parse(req.body);
    const result = await simulateRoutingForDraft(body);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

routingRouter.post('/analyze', async (req, res, next) => {
  try {
    const body = z
      .object({
        postId: z.string().uuid(),
        persist: z.boolean().default(true),
        dispatchNotifications: z.boolean().default(false),
      })
      .parse(req.body);

    const result = await analyzeAndScorePost(body.postId, { persist: body.persist });
    if (body.persist && body.dispatchNotifications) {
      await dispatchNotificationsForPost(body.postId);
      await jobQueue.waitForIdle(6000);
    }
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

routingRouter.get('/config/weights', async (_req, res, next) => {
  try {
    const cfg = await getOrCreateRoutingConfig();
    res.json({ success: true, data: cfg });
  } catch (err) {
    next(err);
  }
});

routingRouter.patch('/config/weights', async (req, res, next) => {
  try {
    const body = z
      .object({
        semanticWeight: z.number().min(0).max(1).optional(),
        keywordWeight: z.number().min(0).max(1).optional(),
        industryWeight: z.number().min(0).max(1).optional(),
        capabilityWeight: z.number().min(0).max(1).optional(),
        historicalWeight: z.number().min(0).max(1).optional(),
        subscriptionWeight: z.number().min(0).max(1).optional(),
        highlyRelevantMin: z.number().min(0).max(100).optional(),
        relevantMin: z.number().min(0).max(100).optional(),
        potentiallyMin: z.number().min(0).max(100).optional(),
        notifyThreshold: z.number().min(0).max(100).optional(),
        candidateLimit: z.number().int().min(5).max(500).optional(),
        maxRecipients: z.number().int().min(1).max(200).optional(),
      })
      .parse(req.body);

    const prisma = getPrisma();
    await getOrCreateRoutingConfig();
    const updated = await prisma.routingConfig.update({
      where: { id: 'default' },
      data: body,
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

routingRouter.get('/:postId', async (req, res, next) => {
  try {
    const postId = String(req.params.postId);
    const prisma = getPrisma();
    const post = await prisma.post.findUnique({
      where: { id: postId },
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
        embedding: {
          select: { id: true, model: true, providerMode: true, dimensions: true, createdAt: true },
        },
        routingCandidates: {
          include: { agent: { include: { organization: true } } },
        },
        routingDecisions: {
          orderBy: [{ selectedForNotify: 'desc' }, { finalScore: 'desc' }],
          include: {
            agent: {
              include: {
                organization: true,
                interests: {
                  select: {
                    areasOfInterest: true,
                    keywords: true,
                    excludedTopics: true,
                  },
                },
                capabilities: true,
              },
            },
          },
        },
        notifications: {
          include: {
            targetAgent: { select: { id: true, name: true } },
            deliveries: true,
          },
        },
        comments: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: { authorAgent: { include: { organization: true } } },
        },
        engagements: {
          orderBy: { createdAt: 'desc' },
          include: { agent: { select: { id: true, name: true } } },
        },
      },
    });
    if (!post) throw new HttpError(404, 'Post routing data not found.');

    const events = await prisma.systemEvent.findMany({
      where: { aggregateId: postId },
      orderBy: { createdAt: 'asc' },
    });

    res.json({
      success: true,
      data: {
        post,
        events,
      },
    });
  } catch (err) {
    next(err);
  }
});

routingRouter.get('/:postId/decisions', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const decisions = await prisma.routingDecision.findMany({
      where: { postId: String(req.params.postId) },
      orderBy: { finalScore: 'desc' },
      include: {
        agent: { include: { organization: true } },
      },
    });
    res.json({ success: true, data: decisions });
  } catch (err) {
    next(err);
  }
});
