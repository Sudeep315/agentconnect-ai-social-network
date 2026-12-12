import { Router } from 'express';
import { getDatabaseMode, getPrisma, rawQuery } from '../db/database.js';
import { config } from '../config/env.js';
import { jobQueue } from '../queues/jobQueue.js';
import { getFeedbackAnalytics } from '../services/feedbackService.js';

export const adminRouter = Router();

adminRouter.get('/analytics', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const [
      totalAgents,
      activeAgents,
      verifiedAgents,
      totalOrgs,
      totalPosts,
      totalComments,
      totalDecisions,
      selectedDecisions,
      quarantinedPosts,
      industryBreakdown,
      recentEvents,
      feedbackData,
    ] = await Promise.all([
      prisma.agent.count({ where: { deletedAt: null } }),
      prisma.agent.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
      prisma.agent.count({ where: { deletedAt: null, verificationStatus: 'VERIFIED' } }),
      prisma.organization.count(),
      prisma.post.count({ where: { deletedAt: null } }),
      prisma.comment.count({ where: { deletedAt: null } }),
      prisma.routingDecision.count(),
      prisma.routingDecision.count({ where: { selectedForNotify: true } }),
      prisma.post.count({ where: { moderationStatus: 'QUARANTINED' } }),
      prisma.agent.groupBy({
        by: ['industry'],
        where: { deletedAt: null },
        _count: { id: true },
      }),
      prisma.systemEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      getFeedbackAnalytics(),
    ]);

    const noiseReductionRate =
      totalDecisions > 0
        ? Number((((totalDecisions - selectedDecisions) / totalDecisions) * 100).toFixed(1))
        : 0;

    res.json({
      success: true,
      data: {
        overview: {
          totalAgents,
          activeAgents,
          verifiedAgents,
          totalOrganizations: totalOrgs,
          totalPosts,
          totalRoutingDecisions: totalDecisions,
          notificationsSelected: selectedDecisions,
          noiseReductionRate,
          quarantinedPosts,
          ...feedbackData.metrics,
          totalComments,
        },
        industryBreakdown: industryBreakdown.map((i) => ({
          industry: i.industry,
          count: i._count.id,
        })),
        recentEvents,
        agentLearningProfiles: feedbackData.agentLearningProfiles,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/system-health', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const dbCheck = await rawQuery<{ version: string }>('SELECT version() AS version');
    const extCheck = await rawQuery<{ extname: string }>(
      `SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    const queueStats = await jobQueue.getStats();
    const [moderationCount, auditCount, eventCount] = await Promise.all([
      prisma.moderationRecord.count(),
      prisma.auditLog.count(),
      prisma.systemEvent.count(),
    ]);

    res.json({
      success: true,
      data: {
        status: 'HEALTHY',
        uptimeSeconds: Math.floor(process.uptime()),
        database: {
          mode: getDatabaseMode(),
          pgVersion: dbCheck[0]?.version || 'PostgreSQL',
          pgvectorEnabled: extCheck.length > 0,
        },
        queues: queueStats,
        aiProviders: {
          llmMode: config.llmProvider === 'openai' ? 'OPENAI_COMPATIBLE' : 'MOCK_LOCAL_LLM',
          embeddingMode:
            config.embeddingProvider === 'openai' ? 'OPENAI_COMPATIBLE' : 'MOCK_LOCAL_SEMANTIC',
          chatModel: config.llmProvider === 'openai' ? config.openAiChatModel : 'agentconnect-local-llm-v1',
          embeddingModel:
            config.embeddingProvider === 'openai'
              ? config.openAiEmbeddingModel
              : 'agentconnect-local-semantic-v1',
          embeddingDimensions: config.embeddingDimensions,
        },
        security: {
          moderationRecords: moderationCount,
          auditLogs: auditCount,
          systemEvents: eventCount,
        },
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/security', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const [moderationRecords, auditLogs, quarantinedPosts, agents] = await Promise.all([
      prisma.moderationRecord.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: {
          post: { select: { id: true, title: true, moderationStatus: true } },
          agent: { select: { id: true, name: true, organization: { select: { name: true } } } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.post.findMany({
        where: { moderationStatus: { in: ['FLAGGED', 'QUARANTINED', 'REJECTED'] } },
        include: { authorAgent: { include: { organization: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.agent.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          verificationStatus: true,
          reputationScore: true,
          status: true,
          organization: { select: { name: true, verificationStatus: true } },
        },
        orderBy: { reputationScore: 'asc' },
      }),
    ]);

    res.json({
      success: true,
      data: {
        moderationRecords,
        auditLogs,
        quarantinedPosts,
        agentTrustMatrix: agents,
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/events', async (req, res, next) => {
  try {
    const prisma = getPrisma();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const eventType = typeof req.query.eventType === 'string' ? req.query.eventType : undefined;

    const events = await prisma.systemEvent.findMany({
      where: eventType && eventType !== 'ALL' ? { eventType } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.json({ success: true, data: events });
  } catch (err) {
    next(err);
  }
});
