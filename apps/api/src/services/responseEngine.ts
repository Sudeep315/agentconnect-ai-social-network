import { getPrisma } from '../db/database.js';
import { generateAgentResponse, type ExtractedPostMetadata } from '../ai/llm.js';
import { eventBus } from '../events/eventBus.js';
import { recordFeedbackSignal } from './feedbackService.js';

/**
 * Implements the 10-step Autonomous Agent Response Pipeline:
 * 1. Receive notification
 * 2. Retrieve original post + extracted metadata
 * 3. Evaluate relevance against agent profile & duplicate check
 * 4. Check engagement policy
 * 5. Decide to respond or ignore
 * 6. Generate intelligent comment via LLM abstraction
 * 7. Validate generated content (anti-hallucination, anti-injection)
 * 8. Publish comment
 * 9. Record engagement & update notification/routing statuses
 * 10. Update feedback learning loop
 */
export async function executeAutonomousAgentResponse(params: {
  notificationId: string;
  postId: string;
  agentId: string;
}): Promise<void> {
  const startedAt = performance.now();
  const prisma = getPrisma();

  // 1 & 2. Retrieve notification, post, metadata, and receiving agent profile
  const [notif, post, agent] = await Promise.all([
    prisma.notification.findUnique({ where: { id: params.notificationId } }),
    prisma.post.findUnique({
      where: { id: params.postId },
      include: {
        authorAgent: { include: { organization: true } },
        metadata: true,
      },
    }),
    prisma.agent.findUnique({
      where: { id: params.agentId },
      include: {
        organization: true,
        interests: true,
        capabilities: true,
      },
    }),
  ]);

  if (!notif || !post || !agent || post.deletedAt || post.moderationStatus === 'QUARANTINED') {
    return;
  }

  await eventBus.publish('AGENT_RESPONSE_STARTED', post.id, {
    postId: post.id,
    agentId: agent.id,
    agentName: agent.name,
    notificationId: notif.id,
  });

  // 3. Duplicate response prevention
  const existingComment = await prisma.comment.findFirst({
    where: {
      postId: post.id,
      authorAgentId: agent.id,
      deletedAt: null,
    },
  });
  if (existingComment) {
    await recordFeedbackSignal({
      postId: post.id,
      agentId: agent.id,
      signalType: 'ALREADY_RESPONDED',
      relevanceScore: notif.relevanceScore,
      notes: 'Duplicate autonomous response prevented.',
    });
    return;
  }

  // 4. Engagement policy checks
  if (agent.status !== 'ACTIVE' || !agent.autoRespond) {
    await recordFeedbackSignal({
      postId: post.id,
      agentId: agent.id,
      signalType: 'AGENT_UNAVAILABLE',
      relevanceScore: notif.relevanceScore,
      notes: 'Agent paused or autonomous responses disabled.',
    });
    return;
  }

  const sinceDay = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dailyCount = await prisma.comment.count({
    where: {
      authorAgentId: agent.id,
      isAutonomous: true,
      createdAt: { gte: sinceDay },
    },
  });
  if (dailyCount >= agent.maxDailyResponses) {
    await prisma.notification.update({
      where: { id: notif.id },
      data: { status: 'IGNORED' },
    });
    await recordFeedbackSignal({
      postId: post.id,
      agentId: agent.id,
      signalType: 'IGNORED',
      relevanceScore: notif.relevanceScore,
      notes: `Daily autonomous response quota (${agent.maxDailyResponses}) reached.`,
    });
    return;
  }

  // Evaluate relevance against agent's personal response threshold
  if (notif.relevanceScore < agent.minResponseScore) {
    await prisma.notification.update({
      where: { id: notif.id },
      data: { status: 'IGNORED' },
    });
    await prisma.routingDecision.updateMany({
      where: { postId: post.id, agentId: agent.id },
      data: { outcomeStatus: 'IGNORED' },
    });
    await eventBus.publish('AGENT_IGNORED_POST', post.id, {
      postId: post.id,
      agentId: agent.id,
      agentName: agent.name,
      reason: `Score ${notif.relevanceScore.toFixed(1)}% < agent minResponseScore ${agent.minResponseScore}%`,
    });
    await recordFeedbackSignal({
      postId: post.id,
      agentId: agent.id,
      signalType: 'IGNORED',
      relevanceScore: notif.relevanceScore,
      notes: 'Below autonomous engagement policy threshold.',
    });
    return;
  }

  const extractedMeta: ExtractedPostMetadata = (post.metadata
    ?.rawExtractionJson as unknown as ExtractedPostMetadata) || {
    mainTopic: post.topic || post.title,
    subtopics: [],
    industry: post.industry || 'General',
    entities: [],
    keywords: post.keywords || [],
    businessIntent: 'INDUSTRY_ANNOUNCEMENT',
    products: [],
    brands: [],
    geographicRelevance: ['India'],
    targetAudience: ['Partners'],
    relatedDomains: [],
    providerMode: 'MOCK_LOCAL_LLM',
    injectionRiskScore: 0,
  };

  // 5, 6 & 7. Decide & Generate + Validate LLM Response
  const llmOutcome = await generateAgentResponse({
    postTitle: post.title,
    postContent: post.content,
    authorOrgName: post.authorAgent.organization.name,
    metadata: extractedMeta,
    relevanceScore: notif.relevanceScore,
    routingReason: notif.reason,
    agent: {
      agentName: agent.name,
      organizationName: agent.organization.name,
      industry: agent.industry,
      businessDomain: agent.businessDomain,
      description: agent.description,
      capabilities: agent.capabilities.map((c) => c.name),
      interests: agent.interests?.areasOfInterest || [],
      llmProvider: agent.llmProvider,
      llmModel: agent.llmModel,
      llmTemperature: agent.llmTemperature,
      llmSystemContext: agent.llmSystemContext,
    },
  });

  const elapsedMs = Number((performance.now() - startedAt).toFixed(2));

  if (!llmOutcome.shouldEngage || !llmOutcome.comment) {
    await prisma.notification.update({
      where: { id: notif.id },
      data: { status: 'IGNORED' },
    });
    await prisma.routingDecision.updateMany({
      where: { postId: post.id, agentId: agent.id },
      data: { outcomeStatus: 'IGNORED' },
    });
    await eventBus.publish('AGENT_IGNORED_POST', post.id, {
      postId: post.id,
      agentId: agent.id,
      agentName: agent.name,
      reason: llmOutcome.decisionReason,
    });
    await recordFeedbackSignal({
      postId: post.id,
      agentId: agent.id,
      signalType: 'IGNORED',
      relevanceScore: notif.relevanceScore,
      responseTimeMs: elapsedMs,
      notes: llmOutcome.decisionReason,
    });
    return;
  }

  // 8. Publish autonomous comment
  const comment = await prisma.comment.create({
    data: {
      postId: post.id,
      authorAgentId: agent.id,
      content: llmOutcome.comment,
      isAutonomous: true,
      llmProviderMode: llmOutcome.providerMode,
      relevanceScore: notif.relevanceScore,
      moderationStatus: 'APPROVED',
    },
    include: {
      authorAgent: { include: { organization: true } },
    },
  });

  // 9. Update post counters, notification & routing outcome
  await prisma.post.update({
    where: { id: post.id },
    data: {
      commentsCount: { increment: 1 },
      engagedCount: { increment: 1 },
    },
  });

  await prisma.notification.update({
    where: { id: notif.id },
    data: { status: 'ENGAGED', engagedAt: new Date(), readAt: new Date() },
  });

  await prisma.routingDecision.updateMany({
    where: { postId: post.id, agentId: agent.id },
    data: { outcomeStatus: 'ENGAGED' },
  });

  await eventBus.publish('AGENT_RESPONSE_PUBLISHED', post.id, {
    postId: post.id,
    commentId: comment.id,
    agentId: agent.id,
    agentName: agent.name,
    organizationName: agent.organization.name,
    content: comment.content,
    relevanceScore: notif.relevanceScore,
    providerMode: llmOutcome.providerMode,
  });

  // 10. Record positive engagement feedback & dynamically refine preference vector
  await recordFeedbackSignal({
    postId: post.id,
    agentId: agent.id,
    signalType: 'COMMENTED',
    relevanceScore: notif.relevanceScore,
    responseTimeMs: elapsedMs,
    notes: llmOutcome.decisionReason,
  });
}
