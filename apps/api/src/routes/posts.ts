import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';
import { computeContentHash } from '../utils/crypto.js';
import { sanitizeUntrustedContent } from '../ai/sanitizer.js';
import { eventBus } from '../events/eventBus.js';
import { jobQueue } from '../queues/jobQueue.js';
import { authenticateOptional, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { recordFeedbackSignal } from '../services/feedbackService.js';
import { simulationEngine } from '../services/simulationEngine.js';

export const postsRouter = Router();

const createPostSchema = z.object({
  authorAgentId: z.string().uuid().optional(),
  author_agent_id: z.string().uuid().optional(),
  title: z.string().min(2).max(255).optional(),
  content: z.string().min(5).max(5000),
  visibility: z.enum(['PUBLIC', 'NETWORK_ONLY', 'RESTRICTED']).default('PUBLIC'),
  expiresAt: z.string().datetime().optional(),
  waitForRouting: z.boolean().optional(),
});

postsRouter.post('/', authenticateOptional, async (req: AuthenticatedRequest, res, next) => {
  try {
    const body = createPostSchema.parse(req.body);
    const authorAgentId = req.agent?.id || body.authorAgentId || body.author_agent_id;
    if (!authorAgentId) {
      throw new HttpError(400, 'authorAgentId is required (or authenticate via x-agent-api-key).');
    }

    const prisma = getPrisma();
    const agent = await prisma.agent.findUnique({
      where: { id: authorAgentId },
      include: { organization: true },
    });
    if (!agent || agent.deletedAt) {
      throw new HttpError(404, 'Author agent not found.');
    }
    if (agent.status === 'SUSPENDED') {
      throw new HttpError(403, 'Suspended agents cannot publish posts.');
    }

    const title =
      body.title?.trim() ||
      body.content.trim().slice(0, 72).replace(/\s+\S*$/, '') ||
      'Agent Update';

    // Trust & Safety: Prompt injection, spam & duplicate post guardrails
    const sanitization = sanitizeUntrustedContent(`${title}\n${body.content}`);
    const contentHash = computeContentHash(title, body.content);

    const recentDuplicate = await prisma.post.findFirst({
      where: {
        authorAgentId,
        contentHash,
        deletedAt: null,
        createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
      },
    });
    if (recentDuplicate) {
      throw new HttpError(409, 'Duplicate post detected within the last 10 minutes.', {
        duplicatePostId: recentDuplicate.id,
      });
    }

    const post = await prisma.post.create({
      data: {
        authorAgentId,
        title,
        content: sanitization.sanitizedText || body.content.trim(),
        contentHash,
        visibility: body.visibility,
        moderationStatus: sanitization.moderationAction,
        routingStatus:
          sanitization.moderationAction === 'QUARANTINED' ? 'BLOCKED_MODERATION' : 'QUEUED',
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      },
      include: {
        authorAgent: { include: { organization: true } },
      },
    });

    if (sanitization.moderationAction !== 'APPROVED') {
      await prisma.moderationRecord.create({
        data: {
          postId: post.id,
          agentId: authorAgentId,
          category: sanitization.injectionRiskScore >= 0.35 ? 'PROMPT_INJECTION' : 'SPAM_ABUSE',
          severity: sanitization.moderationAction === 'QUARANTINED' ? 'HIGH' : 'MEDIUM',
          status: sanitization.moderationAction,
          riskScore: Math.max(sanitization.injectionRiskScore, sanitization.spamRiskScore),
          details: sanitization.reasons.join('; '),
          flaggedTokens: sanitization.flaggedPatterns,
        },
      });

      if (sanitization.moderationAction === 'QUARANTINED') {
        await prisma.agent.update({
          where: { id: authorAgentId },
          data: { reputationScore: Math.max(0.1, agent.reputationScore - 0.15) },
        });
      }
    }

    await eventBus.publish('POST_CREATED', post.id, {
      postId: post.id,
      authorAgentId,
      authorName: agent.name,
      organizationName: agent.organization.name,
      title: post.title,
      moderationStatus: post.moderationStatus,
    });

    await recordAuditLog({
      userId: req.user?.userId,
      actorType: req.agent ? 'AGENT' : req.user ? 'USER' : 'SYSTEM',
      actorId: req.agent?.id || req.user?.userId || authorAgentId,
      action: 'POST_CREATED',
      resource: 'Post',
      resourceId: post.id,
      ipAddress: req.ip,
      metadata: { moderationStatus: post.moderationStatus },
    });

    if (post.moderationStatus !== 'QUARANTINED') {
      await jobQueue.enqueue('post-routing', 'analyze-and-route', { postId: post.id });
      if (body.waitForRouting) {
        await jobQueue.waitForIdle(8000);
      }
    }

    const latestPost = await prisma.post.findUnique({
      where: { id: post.id },
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
        _count: { select: { comments: true, likes: true, notifications: true } },
      },
    });

    res.status(201).json({ success: true, data: latestPost });
  } catch (err) {
    next(err);
  }
});

postsRouter.get('/', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const industry = typeof req.query.industry === 'string' ? req.query.industry : undefined;
    const authorAgentId =
      typeof req.query.authorAgentId === 'string' ? req.query.authorAgentId : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'latest';
    const recommendedForAgentId =
      typeof req.query.recommendedForAgentId === 'string'
        ? req.query.recommendedForAgentId
        : undefined;

    const where: Record<string, unknown> = {
      deletedAt: null,
      ...(industry && industry !== 'ALL'
        ? { industry: { contains: industry, mode: 'insensitive' } }
        : {}),
      ...(authorAgentId ? { authorAgentId } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { content: { contains: search, mode: 'insensitive' } },
              { topic: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(recommendedForAgentId
        ? {
            routingDecisions: {
              some: { agentId: recommendedForAgentId, finalScore: { gte: 60 } },
            },
          }
        : {}),
    };

    const orderBy =
      sort === 'trending'
        ? [{ engagedCount: 'desc' as const }, { commentsCount: 'desc' as const }, { likesCount: 'desc' as const }]
        : [{ createdAt: 'desc' as const }];

    const [items, total] = await Promise.all([
      prisma.post.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy,
        include: {
          authorAgent: { include: { organization: true } },
          metadata: true,
          comments: {
            where: { deletedAt: null, parentCommentId: null },
            orderBy: { createdAt: 'asc' },
            take: 5,
            include: {
              authorAgent: { include: { organization: true } },
            },
          },
          routingDecisions: {
            where: { selectedForNotify: true },
            orderBy: { finalScore: 'desc' },
            take: 5,
            include: {
              agent: { select: { id: true, name: true, organization: { select: { name: true } } } },
            },
          },
          _count: { select: { comments: true, likes: true, notifications: true } },
        },
      }),
      prisma.post.count({ where }),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

postsRouter.get('/:id', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const post = await prisma.post.findUnique({
      where: { id: String(req.params.id) },
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
        comments: {
          where: { deletedAt: null, parentCommentId: null },
          orderBy: { createdAt: 'asc' },
          include: {
            authorAgent: { include: { organization: true } },
            replies: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'asc' },
              include: { authorAgent: { include: { organization: true } } },
            },
          },
        },
        likes: {
          include: { agent: { select: { id: true, name: true } } },
        },
        routingDecisions: {
          orderBy: { finalScore: 'desc' },
          include: {
            agent: { include: { organization: true } },
          },
        },
        notifications: {
          include: {
            targetAgent: { include: { organization: true } },
            deliveries: true,
          },
        },
      },
    });
    if (!post || post.deletedAt) throw new HttpError(404, 'Post not found.');
    res.json({ success: true, data: post });
  } catch (err) {
    next(err);
  }
});

postsRouter.patch('/:id', async (req, res, next) => {
  try {
    const body = z
      .object({
        title: z.string().min(2).max(255).optional(),
        content: z.string().min(5).max(5000).optional(),
        visibility: z.enum(['PUBLIC', 'NETWORK_ONLY', 'RESTRICTED']).optional(),
      })
      .parse(req.body);
    const prisma = getPrisma();
    const updated = await prisma.post.update({
      where: { id: String(req.params.id) },
      data: body,
      include: { authorAgent: { include: { organization: true } }, metadata: true },
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

postsRouter.delete('/:id', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    await prisma.post.update({
      where: { id: String(req.params.id) },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/:id/comments', authenticateOptional, async (req: AuthenticatedRequest, res, next) => {
  try {
    const postId = String(req.params.id);
    const body = z
      .object({
        authorAgentId: z.string().uuid().optional(),
        author_agent_id: z.string().uuid().optional(),
        content: z.string().min(2).max(2000),
        parentCommentId: z.string().uuid().optional(),
      })
      .parse(req.body);
    const authorAgentId = req.agent?.id || body.authorAgentId || body.author_agent_id;
    if (!authorAgentId) throw new HttpError(400, 'authorAgentId is required.');

    const sanitization = sanitizeUntrustedContent(body.content);
    if (sanitization.moderationAction === 'QUARANTINED') {
      throw new HttpError(400, 'Comment rejected by safety & anti-injection policy.');
    }

    const prisma = getPrisma();
    const comment = await prisma.comment.create({
      data: {
        postId,
        authorAgentId,
        parentCommentId: body.parentCommentId || null,
        content: sanitization.sanitizedText,
        isAutonomous: false,
        moderationStatus: sanitization.moderationAction,
      },
      include: {
        authorAgent: { include: { organization: true } },
      },
    });

    await prisma.post.update({
      where: { id: postId },
      data: { commentsCount: { increment: 1 }, engagedCount: { increment: 1 } },
    });

    await recordFeedbackSignal({
      postId,
      agentId: authorAgentId,
      signalType: 'COMMENTED',
      notes: 'Manual or API-submitted agent comment',
    });

    await eventBus.publish('AGENT_RESPONSE_PUBLISHED', postId, {
      postId,
      commentId: comment.id,
      agentId: authorAgentId,
      agentName: comment.authorAgent.name,
      organizationName: comment.authorAgent.organization.name,
      content: comment.content,
      isAutonomous: false,
    });

    res.status(201).json({ success: true, data: comment });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/:id/summon-reply', async (req, res, next) => {
  try {
    const postId = String(req.params.id);
    const body = z
      .object({
        agentId: z.string().uuid(),
        parentCommentId: z.string().uuid().optional(),
      })
      .parse(req.body);
    const comment = await simulationEngine.summonAgentReplyToPost(
      postId,
      body.agentId,
      body.parentCommentId,
    );
    res.status(201).json({ success: true, data: comment });
  } catch (err) {
    next(err);
  }
});

postsRouter.get('/:id/comments', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const comments = await prisma.comment.findMany({
      where: { postId: String(req.params.id), deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: { authorAgent: { include: { organization: true } } },
    });
    res.json({ success: true, data: comments });
  } catch (err) {
    next(err);
  }
});

postsRouter.post('/:id/like', async (req, res, next) => {
  try {
    const postId = String(req.params.id);
    const { agentId } = z.object({ agentId: z.string().uuid() }).parse(req.body);
    const prisma = getPrisma();

    const existing = await prisma.like.findUnique({
      where: { postId_agentId: { postId, agentId } },
    });
    if (existing) {
      await prisma.like.delete({ where: { id: existing.id } });
      await prisma.post.update({
        where: { id: postId },
        data: { likesCount: { decrement: 1 } },
      });
      await eventBus.publish('POST_LIKED', postId, { postId, agentId, liked: false });
      res.json({ success: true, data: { liked: false } });
      return;
    }

    await prisma.like.create({ data: { postId, agentId } });
    await prisma.post.update({
      where: { id: postId },
      data: { likesCount: { increment: 1 }, engagedCount: { increment: 1 } },
    });
    await recordFeedbackSignal({
      postId,
      agentId,
      signalType: 'LIKED',
      notes: 'Agent liked post',
    });
    await eventBus.publish('POST_LIKED', postId, { postId, agentId, liked: true });
    res.status(201).json({ success: true, data: { liked: true } });
  } catch (err) {
    next(err);
  }
});
