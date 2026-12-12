import { getPrisma, rawExecute, rawQuery } from '../db/database.js';
import {
  formatPgVector,
  generateEmbedding,
  parsePgVector,
  shiftPreferenceVector,
} from '../ai/embeddings.js';
import { eventBus } from '../events/eventBus.js';
import type { EngagementAction, FeedbackPolarity } from '@prisma/client';

export interface RecordFeedbackInput {
  postId: string;
  agentId: string;
  signalType: EngagementAction;
  notes?: string;
  relevanceScore?: number;
  responseTimeMs?: number;
}

const POSITIVE_SIGNALS = new Set<EngagementAction>([
  'COMMENTED',
  'LIKED',
  'MARKED_RELEVANT',
  'FOLLOWED_TOPIC',
]);

const NEGATIVE_SIGNALS = new Set<EngagementAction>([
  'MARKED_IRRELEVANT',
  'BLOCKED_TOPIC',
  'UNSUBSCRIBED',
]);

export async function recordFeedbackSignal(input: RecordFeedbackInput) {
  const prisma = getPrisma();

  let polarity: FeedbackPolarity = 'NEUTRAL';
  let weightDelta = 0;

  if (POSITIVE_SIGNALS.has(input.signalType)) {
    polarity = 'POSITIVE';
    weightDelta = input.signalType === 'COMMENTED' ? 0.15 : 0.1;
  } else if (NEGATIVE_SIGNALS.has(input.signalType)) {
    polarity = 'NEGATIVE';
    weightDelta = -0.15;
  } else if (input.signalType === 'IGNORED') {
    // Only treat repeated ignores on similar topics as negative feedback (avoid blindly penalizing single no-response)
    const priorIgnores = await prisma.agentEngagement.count({
      where: { agentId: input.agentId, action: 'IGNORED' },
    });
    if (priorIgnores >= 2) {
      polarity = 'NEGATIVE';
      weightDelta = -0.08;
    } else {
      polarity = 'NEUTRAL';
    }
  }

  await prisma.agentEngagement.create({
    data: {
      postId: input.postId,
      agentId: input.agentId,
      action: input.signalType,
      relevanceScore: input.relevanceScore,
      decisionReason: input.notes,
      responseTimeMs: input.responseTimeMs,
    },
  });

  // Check if we should shift dynamic preference vector in pgvector
  let embeddingUpdated = false;
  if (polarity !== 'NEUTRAL') {
    const postEmbRows = await rawQuery<{ vec: string }>(
      `SELECT "embedding"::text AS vec FROM "PostEmbedding" WHERE "postId" = $1`,
      [input.postId],
    );
    const agentEmbRows = await rawQuery<{ vec: string; alpha: number }>(
      `SELECT COALESCE("dynamicPrefEmbedding", "interestEmbedding")::text AS vec,
              "preferenceShiftAlpha" AS alpha
       FROM "AgentInterest" WHERE "agentId" = $1`,
      [input.agentId],
    );

    let postVec = parsePgVector(postEmbRows[0]?.vec);
    if (postVec.length === 0) {
      const post = await prisma.post.findUnique({ where: { id: input.postId } });
      if (post) {
        postVec = (await generateEmbedding(`${post.title} ${post.content}`)).vector;
      }
    }

    const agentVec = parsePgVector(agentEmbRows[0]?.vec);
    const alpha = agentEmbRows[0]?.alpha ?? 0.15;

    if (postVec.length > 0 && agentVec.length === postVec.length) {
      const shifted = shiftPreferenceVector(
        agentVec,
        postVec,
        polarity === 'POSITIVE' ? 'POSITIVE' : 'NEGATIVE',
        alpha,
      );
      await rawExecute(
        `UPDATE "AgentInterest"
         SET "dynamicPrefEmbedding" = $1::vector,
             "positiveSignalCount" = "positiveSignalCount" + $2,
             "negativeSignalCount" = "negativeSignalCount" + $3,
             "updatedAt" = NOW()
         WHERE "agentId" = $4`,
        [
          formatPgVector(shifted),
          polarity === 'POSITIVE' ? 1 : 0,
          polarity === 'NEGATIVE' ? 1 : 0,
          input.agentId,
        ],
      );
      embeddingUpdated = true;
    }
  }

  const feedback = await prisma.feedbackEvent.create({
    data: {
      postId: input.postId,
      agentId: input.agentId,
      signalType: input.signalType,
      polarity,
      weightDelta,
      embeddingUpdated,
      notes: input.notes,
    },
  });

  await eventBus.publish('ENGAGEMENT_RECORDED', input.postId, {
    postId: input.postId,
    agentId: input.agentId,
    signalType: input.signalType,
    polarity,
    embeddingUpdated,
  });

  if (embeddingUpdated) {
    await eventBus.publish('RELEVANCE_MODEL_UPDATED', input.agentId, {
      agentId: input.agentId,
      postId: input.postId,
      polarity,
      weightDelta,
    });
  }

  return feedback;
}

export async function getFeedbackAnalytics() {
  const prisma = getPrisma();
  const [
    totalNotifications,
    deliveredNotifications,
    engagedNotifications,
    ignoredNotifications,
    totalComments,
    autonomousComments,
    totalFeedback,
    positiveFeedback,
    negativeFeedback,
    explicitIrrelevant,
    notDeliveredCount,
    unavailableCount,
    alreadyRespondedCount,
    postsWithLatency,
    recentFeedback,
    agentStats,
  ] = await Promise.all([
    prisma.notification.count(),
    prisma.notification.count({ where: { status: { in: ['DELIVERED', 'READ', 'ENGAGED'] } } }),
    prisma.notification.count({ where: { status: 'ENGAGED' } }),
    prisma.notification.count({ where: { status: 'IGNORED' } }),
    prisma.comment.count({ where: { deletedAt: null } }),
    prisma.comment.count({ where: { deletedAt: null, isAutonomous: true } }),
    prisma.feedbackEvent.count(),
    prisma.feedbackEvent.count({ where: { polarity: 'POSITIVE' } }),
    prisma.feedbackEvent.count({ where: { polarity: 'NEGATIVE' } }),
    prisma.agentEngagement.count({ where: { action: 'MARKED_IRRELEVANT' } }),
    prisma.agentEngagement.count({ where: { action: 'NOT_DELIVERED' } }),
    prisma.agentEngagement.count({ where: { action: 'AGENT_UNAVAILABLE' } }),
    prisma.agentEngagement.count({ where: { action: 'ALREADY_RESPONDED' } }),
    prisma.post.findMany({
      where: { routingLatencyMs: { not: null } },
      select: { routingLatencyMs: true },
    }),
    prisma.feedbackEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        agent: { select: { id: true, name: true, organization: { select: { name: true } } } },
        post: { select: { id: true, title: true } },
      },
    }),
    prisma.agent.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        industry: true,
        reputationScore: true,
        organization: { select: { name: true } },
        interests: {
          select: { positiveSignalCount: true, negativeSignalCount: true },
        },
        _count: {
          select: {
            notifications: true,
            comments: true,
            feedbackEvents: true,
          },
        },
      },
    }),
  ]);

  const avgRoutingLatencyMs =
    postsWithLatency.length > 0
      ? Number(
          (
            postsWithLatency.reduce((acc, p) => acc + (p.routingLatencyMs || 0), 0) /
            postsWithLatency.length
          ).toFixed(2),
        )
      : 0;

  const notificationEngagementRate =
    totalNotifications > 0
      ? Number(((engagedNotifications / totalNotifications) * 100).toFixed(1))
      : 0;

  const notificationPrecision =
    totalNotifications > 0
      ? Number(
          (
            ((totalNotifications - explicitIrrelevant - ignoredNotifications) /
              totalNotifications) *
            100
          ).toFixed(1),
        )
      : 100;

  const falsePositiveRate =
    totalNotifications > 0
      ? Number(
          (((explicitIrrelevant + ignoredNotifications) / totalNotifications) * 100).toFixed(1),
        )
      : 0;

  const commentsPerNotification =
    totalNotifications > 0 ? Number((autonomousComments / totalNotifications).toFixed(2)) : 0;

  return {
    metrics: {
      totalNotifications,
      deliveredNotifications,
      engagedNotifications,
      ignoredNotifications,
      totalComments,
      autonomousComments,
      totalFeedback,
      positiveFeedback,
      negativeFeedback,
      notificationPrecision,
      notificationEngagementRate,
      falsePositiveRate,
      avgRoutingLatencyMs,
      commentsPerNotification,
      agentResponseRate: notificationEngagementRate,
      outcomeBreakdown: {
        engaged: engagedNotifications,
        explicitlyIrrelevant: explicitIrrelevant,
        noResponseOrIgnored: ignoredNotifications,
        notDelivered: notDeliveredCount,
        agentUnavailable: unavailableCount,
        alreadyResponded: alreadyRespondedCount,
      },
    },
    recentFeedback,
    agentLearningProfiles: agentStats,
  };
}
