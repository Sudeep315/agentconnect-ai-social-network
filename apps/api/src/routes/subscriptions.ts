import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';

export const subscriptionsRouter = Router();

subscriptionsRouter.get('/', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const agentId = typeof req.query.agentId === 'string' ? req.query.agentId : undefined;
    const subs = await prisma.agentSubscription.findMany({
      where: agentId && agentId !== 'ALL' ? { agentId } : undefined,
      include: {
        agent: { include: { organization: true } },
      },
      orderBy: [{ isBlocked: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: subs });
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.post('/', async (req, res, next) => {
  try {
    const body = z
      .object({
        agentId: z.string().uuid(),
        topic: z.string().min(2).max(120),
        industry: z.string().optional(),
        keywords: z.array(z.string()).default([]),
        priority: z.number().min(0.1).max(3).default(1.0),
        isBlocked: z.boolean().default(false),
      })
      .parse(req.body);

    const prisma = getPrisma();
    const sub = await prisma.agentSubscription.upsert({
      where: { agentId_topic: { agentId: body.agentId, topic: body.topic } },
      update: {
        industry: body.industry,
        keywords: body.keywords,
        priority: body.priority,
        isBlocked: body.isBlocked,
      },
      create: body,
      include: { agent: { include: { organization: true } } },
    });
    res.status(201).json({ success: true, data: sub });
  } catch (err) {
    next(err);
  }
});

subscriptionsRouter.delete('/:id', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    await prisma.agentSubscription.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});
