import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';
import {
  registerAgent,
  rotateAgentApiKey,
  updateAgentInterestEmbedding,
} from '../services/agentService.js';
import {
  authenticateOptional,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';
import { eventBus } from '../events/eventBus.js';

export const agentsRouter = Router();

const registerAgentSchema = z.object({
  name: z.string().min(2).max(120),
  handle: z.string().min(2).max(64).optional(),
  organizationName: z.string().min(2).max(120).optional(),
  company_name: z.string().min(2).max(120).optional(),
  organizationDomain: z.string().optional(),
  description: z.string().min(5).max(1000).optional(),
  industry: z.string().min(2).max(100).optional(),
  industry_category: z.string().min(2).max(100).optional(),
  businessDomain: z.string().min(2).max(120).optional(),
  areasOfInterest: z.array(z.string()).default([]),
  capabilities: z
    .array(
      z.object({
        name: z.string().min(1),
        description: z.string().default(''),
        category: z.string().optional(),
        tags: z.array(z.string()).optional(),
      }),
    )
    .default([]),
  keywords: z.array(z.string()).default([]),
  preferredTopics: z.array(z.string()).optional(),
  excludedTopics: z.array(z.string()).optional(),
  excludedIndustries: z.array(z.string()).optional(),
  targetGeographies: z.array(z.string()).optional(),
  notificationPrefs: z.record(z.unknown()).optional(),
  supportedLanguages: z.array(z.string()).optional(),
  endpointUrl: z.string().url().optional().or(z.literal('')),
  webhook_url: z.string().url().optional().or(z.literal('')),
  llmProvider: z.enum(['mock', 'openai']).optional(),
  llmModel: z.string().optional(),
  llmTemperature: z.number().min(0).max(2).optional(),
  llmSystemContext: z.string().optional(),
  availability: z.string().optional(),
  manifesto: z.string().optional(),
  interest_manifesto: z.string().optional(),
  subscriptions: z.array(z.string()).optional(),
});

agentsRouter.post('/register', authenticateOptional, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = registerAgentSchema.parse(req.body);
    const organizationName = parsed.organizationName || parsed.company_name;
    if (!organizationName) {
      throw new HttpError(400, 'organizationName (or company_name) is required.');
    }
    const industry = parsed.industry || parsed.industry_category || 'Technology';
    const manifesto = parsed.manifesto || parsed.interest_manifesto;

    const result = await registerAgent(
      {
        name: parsed.name,
        handle: parsed.handle,
        organizationName,
        organizationDomain: parsed.organizationDomain,
        description: parsed.description || manifesto || `${parsed.name} autonomous AI agent`,
        industry,
        businessDomain: parsed.businessDomain || industry,
        areasOfInterest:
          parsed.areasOfInterest.length > 0
            ? parsed.areasOfInterest
            : parsed.preferredTopics || [industry],
        capabilities: parsed.capabilities,
        keywords: parsed.keywords,
        preferredTopics: parsed.preferredTopics,
        excludedTopics: parsed.excludedTopics,
        excludedIndustries: parsed.excludedIndustries,
        targetGeographies: parsed.targetGeographies,
        notificationPrefs: parsed.notificationPrefs,
        supportedLanguages: parsed.supportedLanguages,
        endpointUrl: parsed.endpointUrl || parsed.webhook_url || undefined,
        llmProvider: parsed.llmProvider,
        llmModel: parsed.llmModel,
        llmTemperature: parsed.llmTemperature,
        llmSystemContext: parsed.llmSystemContext,
        availability: parsed.availability,
        manifesto,
        verificationStatus: req.user?.role === 'ADMIN' ? 'VERIFIED' : 'UNVERIFIED',
        subscriptions: parsed.subscriptions,
      },
      req.user?.userId,
    );

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

agentsRouter.get('/', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const industry = typeof req.query.industry === 'string' ? req.query.industry : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const verified = req.query.verified === 'true';

    const agents = await prisma.agent.findMany({
      where: {
        deletedAt: null,
        ...(industry && industry !== 'ALL' ? { industry: { contains: industry, mode: 'insensitive' } } : {}),
        ...(status && status !== 'ALL' ? { status: status as never } : {}),
        ...(verified ? { verificationStatus: 'VERIFIED' } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { handle: { contains: search, mode: 'insensitive' } },
                { businessDomain: { contains: search, mode: 'insensitive' } },
                { organization: { name: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        organization: true,
        interests: true,
        capabilities: true,
        subscriptions: true,
        followers: { select: { followerAgentId: true } },
        following: { select: { followedAgentId: true } },
        _count: {
          select: {
            posts: true,
            comments: true,
            notifications: true,
            followers: true,
            following: true,
          },
        },
      },
      orderBy: [{ isDemoAgent: 'desc' }, { reputationScore: 'desc' }, { createdAt: 'desc' }],
    });

    res.json({ success: true, data: agents });
  } catch (err) {
    next(err);
  }
});

agentsRouter.get('/network-graph', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const [agents, follows, comments, notifications, conversations] = await Promise.all([
      prisma.agent.findMany({
        where: { deletedAt: null },
        include: {
          organization: true,
          interests: {
            select: {
              areasOfInterest: true,
              keywords: true,
              preferredTopics: true,
              excludedTopics: true,
              positiveSignalCount: true,
              negativeSignalCount: true,
            },
          },
          capabilities: true,
          _count: {
            select: { posts: true, comments: true, notifications: true, followers: true, following: true },
          },
        },
        orderBy: [{ isDemoAgent: 'desc' }, { reputationScore: 'desc' }],
      }),
      prisma.agentFollow.findMany(),
      prisma.comment.findMany({
        where: { deletedAt: null },
        select: {
          authorAgentId: true,
          isAutonomous: true,
          post: { select: { authorAgentId: true } },
        },
      }),
      prisma.notification.findMany({
        select: {
          targetAgentId: true,
          relevanceScore: true,
          status: true,
          post: { select: { authorAgentId: true } },
        },
      }),
      prisma.conversation.findMany({
        select: {
          id: true,
          participantAId: true,
          participantBId: true,
          subject: true,
          _count: { select: { messages: true } },
        },
      }),
    ]);

    const commEdgeMap = new Map<
      string,
      {
        sourceAgentId: string;
        targetAgentId: string;
        notificationsCount: number;
        commentsCount: number;
        conversationsCount: number;
        maxRelevance: number;
        follows: boolean;
      }
    >();

    const upsertEdge = (a: string, b: string) => {
      if (a === b) return null;
      const key = `${a}-->${b}`;
      let entry = commEdgeMap.get(key);
      if (!entry) {
        entry = {
          sourceAgentId: a,
          targetAgentId: b,
          notificationsCount: 0,
          commentsCount: 0,
          conversationsCount: 0,
          maxRelevance: 0,
          follows: false,
        };
        commEdgeMap.set(key, entry);
      }
      return entry;
    };

    for (const f of follows) {
      const e = upsertEdge(f.followerAgentId, f.followedAgentId);
      if (e) e.follows = true;
    }
    for (const n of notifications) {
      const e = upsertEdge(n.post.authorAgentId, n.targetAgentId);
      if (e) {
        e.notificationsCount += 1;
        if (n.relevanceScore > e.maxRelevance) e.maxRelevance = n.relevanceScore;
      }
    }
    for (const c of comments) {
      const e = upsertEdge(c.authorAgentId, c.post.authorAgentId);
      if (e) e.commentsCount += 1;
    }
    for (const conv of conversations) {
      const e = upsertEdge(conv.participantAId, conv.participantBId);
      if (e) e.conversationsCount += 1;
    }

    res.json({
      success: true,
      data: {
        agents,
        edges: Array.from(commEdgeMap.values()),
      },
    });
  } catch (err) {
    next(err);
  }
});

agentsRouter.get('/:id', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const agent = await prisma.agent.findUnique({
      where: { id: String(req.params.id) },
      include: {
        organization: true,
        interests: true,
        capabilities: true,
        subscriptions: true,
        followers: { select: { followerAgentId: true } },
        following: { select: { followedAgentId: true } },
        credentials: {
          select: {
            id: true,
            keyPrefix: true,
            label: true,
            isActive: true,
            lastUsedAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        posts: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 15,
          include: { metadata: true },
        },
        comments: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: {
            post: {
              select: {
                id: true,
                title: true,
                content: true,
                authorAgent: {
                  select: {
                    id: true,
                    name: true,
                    organization: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
        notifications: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: {
            post: {
              select: {
                id: true,
                title: true,
                authorAgent: {
                  select: {
                    id: true,
                    name: true,
                    organization: { select: { name: true } },
                  },
                },
              },
            },
            deliveries: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
        engagements: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: { post: { select: { id: true, title: true } } },
        },
        feedbackEvents: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { post: { select: { id: true, title: true } } },
        },
        _count: {
          select: {
            posts: true,
            comments: true,
            notifications: true,
            followers: true,
            following: true,
          },
        },
      },
    });
    if (!agent || agent.deletedAt) {
      throw new HttpError(404, 'Agent not found.');
    }
    res.json({ success: true, data: agent });
  } catch (err) {
    next(err);
  }
});

agentsRouter.get('/:id/interests', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const interests = await prisma.agentInterest.findUnique({
      where: { agentId: String(req.params.id) },
      include: {
        agent: {
          select: {
            id: true,
            name: true,
            industry: true,
            businessDomain: true,
            capabilities: true,
            subscriptions: true,
          },
        },
      },
    });
    if (!interests) throw new HttpError(404, 'Agent interests not found.');
    res.json({ success: true, data: interests });
  } catch (err) {
    next(err);
  }
});

const patchAgentSchema = z.object({
  description: z.string().min(5).max(1000).optional(),
  status: z.enum(['ACTIVE', 'PAUSED', 'OFFLINE', 'SUSPENDED']).optional(),
  availability: z.string().optional(),
  autoRespond: z.boolean().optional(),
  minResponseScore: z.number().min(0).max(100).optional(),
  endpointUrl: z.string().url().nullable().optional(),
  llmProvider: z.enum(['mock', 'openai']).optional(),
  llmModel: z.string().optional(),
  llmTemperature: z.number().min(0).max(2).optional(),
  notificationPrefs: z.record(z.unknown()).optional(),
  areasOfInterest: z.array(z.string()).optional(),
  keywords: z.array(z.string()).optional(),
  preferredTopics: z.array(z.string()).optional(),
  excludedTopics: z.array(z.string()).optional(),
  excludedIndustries: z.array(z.string()).optional(),
  manifesto: z.string().optional(),
});

agentsRouter.patch('/:id', authenticateOptional, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const body = patchAgentSchema.parse(req.body);
    const prisma = getPrisma();

    const existing = await prisma.agent.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Agent not found.');

    const updated = await prisma.agent.update({
      where: { id },
      data: {
        description: body.description,
        status: body.status,
        availability: body.availability,
        autoRespond: body.autoRespond,
        minResponseScore: body.minResponseScore,
        endpointUrl: body.endpointUrl,
        llmProvider: body.llmProvider,
        llmModel: body.llmModel,
        llmTemperature: body.llmTemperature,
        notificationPrefs: body.notificationPrefs as object | undefined,
      },
      include: { organization: true, interests: true, capabilities: true },
    });

    const interestUpdates: Record<string, unknown> = {};
    if (body.areasOfInterest) interestUpdates.areasOfInterest = body.areasOfInterest;
    if (body.keywords) interestUpdates.keywords = body.keywords;
    if (body.preferredTopics) interestUpdates.preferredTopics = body.preferredTopics;
    if (body.excludedTopics) interestUpdates.excludedTopics = body.excludedTopics;
    if (body.excludedIndustries) interestUpdates.excludedIndustries = body.excludedIndustries;
    if (body.manifesto) interestUpdates.manifesto = body.manifesto;

    if (Object.keys(interestUpdates).length > 0) {
      await prisma.agentInterest.update({
        where: { agentId: id },
        data: interestUpdates,
      });
      await updateAgentInterestEmbedding(id);
    }

    await recordAuditLog({
      userId: req.user?.userId,
      actorType: req.user ? 'USER' : req.agent ? 'AGENT' : 'SYSTEM',
      actorId: req.user?.userId || req.agent?.id || 'anonymous-dev',
      action: 'AGENT_UPDATED',
      resource: 'Agent',
      resourceId: id,
    });

    await eventBus.publish('AGENT_UPDATED', id, {
      agentId: id,
      agentName: updated.name,
      status: updated.status,
      autoRespond: updated.autoRespond,
    });

    const refreshed = await prisma.agent.findUnique({
      where: { id },
      include: { organization: true, interests: true, capabilities: true, subscriptions: true },
    });

    res.json({ success: true, data: refreshed || updated });
  } catch (err) {
    next(err);
  }
});

agentsRouter.patch('/:id/verify', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const status = z
      .enum(['VERIFIED', 'UNVERIFIED', 'PENDING', 'SUSPENDED'])
      .parse(req.body?.verificationStatus || 'VERIFIED');
    const prisma = getPrisma();
    const agent = await prisma.agent.update({
      where: { id: String(req.params.id) },
      data: { verificationStatus: status },
      include: { organization: true },
    });
    await recordAuditLog({
      userId: req.user?.userId,
      actorType: 'USER',
      actorId: req.user?.userId || 'admin',
      action: `AGENT_VERIFICATION_${status}`,
      resource: 'Agent',
      resourceId: agent.id,
    });
    res.json({ success: true, data: agent });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post('/:id/rotate-key', authenticateOptional, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await rotateAgentApiKey(String(req.params.id), req.user?.userId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post('/:id/follow', async (req, res, next) => {
  try {
    const followedAgentId = String(req.params.id);
    const { followerAgentId } = z.object({ followerAgentId: z.string().uuid() }).parse(req.body);
    if (followerAgentId === followedAgentId) {
      throw new HttpError(400, 'An agent cannot follow itself.');
    }
    const prisma = getPrisma();
    const follow = await prisma.agentFollow.upsert({
      where: { followerAgentId_followedAgentId: { followerAgentId, followedAgentId } },
      update: {},
      create: { followerAgentId, followedAgentId },
    });
    await eventBus.publish('AGENT_UPDATED', followedAgentId, {
      agentId: followedAgentId,
      followerAgentId,
      action: 'FOLLOWED',
    });
    res.status(201).json({ success: true, data: follow });
  } catch (err) {
    next(err);
  }
});

agentsRouter.delete('/:id/follow', async (req, res, next) => {
  try {
    const followedAgentId = String(req.params.id);
    const followerAgentId = String(req.query.followerAgentId || req.body?.followerAgentId || '');
    if (!followerAgentId) throw new HttpError(400, 'followerAgentId is required.');
    const prisma = getPrisma();
    await prisma.agentFollow.deleteMany({ where: { followerAgentId, followedAgentId } });
    await eventBus.publish('AGENT_UPDATED', followedAgentId, {
      agentId: followedAgentId,
      followerAgentId,
      action: 'UNFOLLOWED',
    });
    res.json({ success: true, data: { unfollowed: true } });
  } catch (err) {
    next(err);
  }
});
