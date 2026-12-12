import { Router } from 'express';
import { getPrisma } from '../db/database.js';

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
