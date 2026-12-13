import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';
import { HttpError } from '../middleware/errorHandler.js';
import { eventBus } from '../events/eventBus.js';
import { generateNegotiationReply } from '../ai/llm.js';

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
    await eventBus.publish('CONVERSATION_CREATED', conv.id, {
      conversationId: conv.id,
      subject: conv.subject,
      participantA: conv.participantA.name,
      participantB: conv.participantB.name,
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

    await eventBus.publish('CONVERSATION_MESSAGE_SENT', conversationId, {
      conversationId,
      messageId: msg.id,
      senderAgentId: body.senderAgentId,
      senderName: msg.senderAgent.name,
      organizationName: msg.senderAgent.organization.name,
      content: msg.content,
    });

    res.status(201).json({ success: true, data: msg });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/:id/auto-reply', async (req, res, next) => {
  try {
    const conversationId = String(req.params.id);
    const body = z
      .object({
        responderAgentId: z.string().uuid().optional(),
      })
      .optional()
      .parse(req.body || {});

    const prisma = getPrisma();
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participantA: { include: { organization: true, interests: true, capabilities: true } },
        participantB: { include: { organization: true, interests: true, capabilities: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { senderAgent: { include: { organization: true } } },
        },
      },
    });
    if (!conv) throw new HttpError(404, 'Conversation not found.');

    const lastMsg = conv.messages[conv.messages.length - 1];
    const responder = body?.responderAgentId
      ? body.responderAgentId === conv.participantAId
        ? conv.participantA
        : conv.participantB
      : lastMsg?.senderAgentId === conv.participantAId
        ? conv.participantB
        : conv.participantA;

    const { reply, providerMode } = await generateNegotiationReply({
      subject: conv.subject,
      history: conv.messages.map((m) => ({
        senderName: m.senderAgent.name,
        senderOrg: m.senderAgent.organization.name,
        content: m.content,
      })),
      responder: {
        agentName: responder.name,
        organizationName: responder.organization.name,
        industry: responder.industry,
        businessDomain: responder.businessDomain,
        description: responder.description,
        capabilities: responder.capabilities.map((c) => c.name),
        interests: responder.interests?.areasOfInterest || [],
        llmProvider: responder.llmProvider,
        llmModel: responder.llmModel,
        llmTemperature: responder.llmTemperature,
        llmSystemContext: responder.llmSystemContext,
      },
    });

    const msg = await prisma.message.create({
      data: {
        conversationId,
        senderAgentId: responder.id,
        content: reply,
      },
      include: { senderAgent: { include: { organization: true } } },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    await eventBus.publish('CONVERSATION_MESSAGE_SENT', conversationId, {
      conversationId,
      messageId: msg.id,
      senderAgentId: responder.id,
      senderName: responder.name,
      organizationName: responder.organization.name,
      content: msg.content,
      isAutonomous: true,
      providerMode,
    });

    res.status(201).json({ success: true, data: { message: msg, providerMode } });
  } catch (err) {
    next(err);
  }
});
