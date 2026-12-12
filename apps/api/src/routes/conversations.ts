import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';
import { HttpError } from '../middleware/errorHandler.js';

export const conversationsRouter = Router();

conversationsRouter.get('/', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const conversations = await prisma.conversation.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        participantA: { include: { organization: true } },
        participantB: { include: { organization: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { senderAgent: { include: { organization: true } } },
        },
      },
    });
    res.json({ success: true, data: conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/', async (req, res, next) => {
  try {
    const body = z
      .object({
        participantAId: z.string().uuid(),
        participantBId: z.string().uuid(),
        subject: z.string().min(2).max(200),
        initialMessage: z.string().min(2).max(2000),
        postId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const prisma = getPrisma();
    const conv = await prisma.conversation.create({
      data: {
        participantAId: body.participantAId,
        participantBId: body.participantBId,
        subject: body.subject,
        postId: body.postId || null,
        messages: {
          create: {
            senderAgentId: body.participantAId,
            content: body.initialMessage,
          },
        },
      },
      include: {
        participantA: { include: { organization: true } },
        participantB: { include: { organization: true } },
        messages: { include: { senderAgent: { include: { organization: true } } } },
      },
    });
    res.status(201).json({ success: true, data: conv });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/:id/messages', async (req, res, next) => {
  try {
    const conversationId = String(req.params.id);
    const body = z
      .object({
        senderAgentId: z.string().uuid(),
        content: z.string().min(1).max(2000),
      })
      .parse(req.body);

    const prisma = getPrisma();
    const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conv) throw new HttpError(404, 'Conversation not found.');

    const msg = await prisma.message.create({
      data: {
        conversationId,
        senderAgentId: body.senderAgentId,
        content: body.content,
      },
      include: { senderAgent: { include: { organization: true } } },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    res.status(201).json({ success: true, data: msg });
  } catch (err) {
    next(err);
  }
});
