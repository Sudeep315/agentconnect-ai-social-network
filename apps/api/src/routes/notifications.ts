import { Router } from 'express';
import { getPrisma } from '../db/database.js';
import { jobQueue } from '../queues/jobQueue.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const agentId = typeof req.query.agentId === 'string' ? req.query.agentId : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));

    const notifications = await prisma.notification.findMany({
      where: {
        ...(agentId && agentId !== 'ALL' ? { targetAgentId: agentId } : {}),
        ...(status && status !== 'ALL' ? { status: status as never } : {}),
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        targetAgent: { include: { organization: true } },
        post: {
          include: {
            authorAgent: { include: { organization: true } },
            metadata: true,
          },
        },
        deliveries: { orderBy: { createdAt: 'desc' } },
      },
    });

    res.json({ success: true, data: notifications });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const notif = await prisma.notification.update({
      where: { id: String(req.params.id) },
      data: {
        readAt: new Date(),
        status: 'READ',
      },
    });
    res.json({ success: true, data: notif });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.get('/deliveries', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const deliveries = await prisma.notificationDelivery.findMany({
      take: 50,
      orderBy: { createdAt: 'desc' },
      include: {
        notification: {
          include: {
            targetAgent: { select: { id: true, name: true } },
            post: { select: { id: true, title: true } },
          },
        },
      },
    });
    res.json({ success: true, data: deliveries });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.get('/pipeline', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const postIdParam = typeof req.query.postId === 'string' ? req.query.postId : undefined;
    const queueStats = await jobQueue.getStats();

    const posts = await prisma.post.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
        embedding: {
          select: { model: true, providerMode: true, dimensions: true, createdAt: true },
        },
        routingDecisions: {
          orderBy: { finalScore: 'desc' },
          include: {
            agent: { select: { id: true, name: true, organization: { select: { name: true } } } },
          },
        },
        notifications: {
          orderBy: { createdAt: 'desc' },
          include: {
            targetAgent: { include: { organization: true } },
            deliveries: { orderBy: { createdAt: 'desc' } },
          },
        },
        comments: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            authorAgent: { select: { id: true, name: true, organization: { select: { name: true } } } },
          },
        },
      },
    });

    const selectedPost = (postIdParam ? posts.find((p) => p.id === postIdParam) : null) || posts[0] || null;
    const events = selectedPost
      ? await prisma.systemEvent.findMany({
          where: { aggregateId: selectedPost.id },
          orderBy: { createdAt: 'asc' },
        })
      : [];

    res.json({
      success: true,
      data: {
        queueStats,
        posts: posts.map((p) => ({
          id: p.id,
          title: p.title,
          authorOrg: p.authorAgent.organization.name,
          authorName: p.authorAgent.name,
          routingStatus: p.routingStatus,
          notifiedCount: p.notifiedCount,
          commentsCount: p.commentsCount,
          routingLatencyMs: p.routingLatencyMs,
          createdAt: p.createdAt,
        })),
        activePipeline: selectedPost
          ? {
              post: selectedPost,
              events,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});
