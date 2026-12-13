import { getPrisma, rawExecute, rawQuery } from '../db/database.js';
import { config } from '../config/env.js';
import {
  cosineSimilarity,
  formatPgVector,
  generateEmbedding,
} from '../ai/embeddings.js';
import { extractPostMetadata, type ExtractedPostMetadata } from '../ai/llm.js';

export interface RoutingWeights {
  semanticWeight: number;
  keywordWeight: number;
  industryWeight: number;
  capabilityWeight: number;
  historicalWeight: number;
  subscriptionWeight: number;
  highlyRelevantMin: number;
  relevantMin: number;
  potentiallyMin: number;
  notifyThreshold: number;
  candidateLimit: number;
  maxRecipients: number;
}

export interface AgentScoringBreakdown {
  agentId: string;
  agentName: string;
  organizationName: string;
  industry: string;
  businessDomain: string;
  semanticScore: number;
  keywordScore: number;
  industryScore: number;
  capabilityScore: number;
  historicalScore: number;
  subscriptionScore: number;
  negativePenalty: number;
  finalScore: number;
  rank: number | null;
  tier: 'HIGHLY_RELEVANT' | 'RELEVANT' | 'POTENTIALLY_RELEVANT' | 'BELOW_THRESHOLD' | 'EXCLUDED';
  selectedForNotify: boolean;
  excluded: boolean;
  exclusionReason: string | null;
  explanation: string;
  matchedSignals: {
    matchedKeywords: string[];
    matchedDomains: string[];
    matchedCapabilities: string[];
    matchedSubscriptions: string[];
    followsAuthor: boolean;
    cosineRaw: number;
    effectiveThreshold?: number;
    weightedContributions?: {
      semantic: number;
      keyword: number;
      industry: number;
      capability: number;
      historical: number;
      subscription: number;
      penalty: number;
    };
  };
}

export interface StageFunnelMetrics {
  totalRegisteredAgents: number;
  stage1EligibleCount: number;
  stage1ExcludedCount: number;
  stage2CandidatesCount: number;
  stage3SelectedCount: number;
  stage1LatencyMs: number;
  stage2LatencyMs: number;
  stage3LatencyMs: number;
  totalLatencyMs: number;
  rerankerMode: string;
}

export interface PostRoutingResult {
  postId: string;
  metadata: ExtractedPostMetadata;
  embeddingModel: string;
  embeddingProviderMode: string;
  totalEligibleAgents: number;
  candidateCount: number;
  selectedRecipientsCount: number;
  latencyMs: number;
  stageMetrics: StageFunnelMetrics;
  weightsUsed: RoutingWeights;
  decisions: AgentScoringBreakdown[];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const GENERIC_WORDS = new Set([
  'autonomous', 'agent', 'platform', 'enterprise', 'company', 'services', 'service',
  'solutions', 'solution', 'technology', 'technologies', 'system', 'systems', 'india',
  'global', 'digital', 'management', 'intelligence', 'network', 'operations', 'product',
  'products', 'update', 'updates', 'announcement', 'offer', 'offers', 'engine', 'real',
  'time', 'support', 'supports', 'across', 'focused', 'exclusively', 'interested',
]);

function tokenize(text: string, dropGeneric = false): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/e-commerce/g, 'ecommerce')
    .replace(/two-wheeler/g, 'twowheeler')
    .replace(/last-mile/g, 'lastmile')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (!dropGeneric) return new Set(tokens);
  return new Set(tokens.filter((t) => !GENERIC_WORDS.has(t)));
}

function phraseMatches(phrase: string, textLower: string, tokenSet: Set<string>): boolean {
  const p = phrase.toLowerCase().trim();
  if (!p) return false;
  if (p.includes(' ')) {
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(textLower);
  }
  return tokenSet.has(p);
}

// General cross-domain business affinity matrix (whole-word/phrase domain matching, NEVER company-hardcoded)
const CROSS_DOMAIN_AFFINITY: Array<{
  postSignals: string[];
  agentSignals: string[];
  score: number;
  reason: string;
}> = [
  {
    postSignals: ['food', 'delivery', 'deliveries', 'quick commerce', 'ecommerce', 'retail', 'promotion', 'discount', 'festival', 'diwali', 'cashback'],
    agentSignals: ['payment', 'payments', 'upi', 'fintech', 'wallet', 'cashback', 'gateway', 'merchant'],
    score: 92,
    reason: 'Digital payment offers and cashback partnerships on consumer commerce',
  },
  {
    postSignals: ['food', 'delivery', 'deliveries', 'ecommerce', 'retail', 'promotion', 'discount', 'festival', 'diwali', 'travel', 'shopping'],
    agentSignals: ['bank', 'banking', 'credit card', 'credit cards', 'financial services', 'consumer finance', 'emi', 'lending'],
    score: 88,
    reason: 'Consumer payment offers, co-branded EMI, and card-related promotions',
  },
  {
    postSignals: ['promotion', 'discount', 'festival', 'diwali', 'retail', 'consumer', 'quick commerce', 'delivery', 'deliveries'],
    agentSignals: ['ecommerce', 'marketplace', 'retail', 'shopping'],
    score: 80,
    reason: 'Overlapping consumer retail promotions and festive demand cohorts',
  },
  {
    postSignals: ['electric', 'ev', 'vehicle', 'vehicles', 'battery', 'charging', 'mobility', 'scooter', 'automotive'],
    agentSignals: ['electric vehicle', 'electric vehicles', 'automotive', 'mobility', 'battery', 'manufacturing'],
    score: 95,
    reason: 'Direct alignment in electric mobility, battery systems, and automotive engineering',
  },
  {
    postSignals: ['electric', 'ev', 'vehicle', 'battery', 'fleet', 'twowheeler'],
    agentSignals: ['insurance', 'auto finance', 'logistics', 'fulfillment', 'freight', 'charging', 'fleet'],
    score: 84,
    reason: 'Ecosystem adjacency across EV fleet logistics, vehicle financing, or charging infrastructure',
  },
  {
    postSignals: ['electric', 'ev', 'vehicle', 'telemetry', 'connected', 'battery'],
    agentSignals: ['iot', 'telemetry', '5g', 'telecom', 'connected'],
    score: 82,
    reason: 'Connected vehicle IoT telemetry and 5G edge network integration alignment',
  },
  {
    postSignals: ['fraud', 'security', 'kyc', 'aml', 'risk', 'compliance', 'breach', 'chargeback'],
    agentSignals: ['bank', 'banking', 'payment', 'payments', 'fintech', 'cybersecurity', 'fraud', 'gateway'],
    score: 90,
    reason: 'Shared fraud prevention, transaction risk, and regulatory compliance scope',
  },
  {
    postSignals: ['ai', 'llm', 'cloud', 'api', 'saas', 'infrastructure', 'gpu'],
    agentSignals: ['ai', 'cloud', 'software', 'saas', 'developer', 'telecom'],
    score: 90,
    reason: 'Direct overlap in enterprise AI infrastructure and developer platforms',
  },
];

export async function getOrCreateRoutingConfig(): Promise<RoutingWeights> {
  const prisma = getPrisma();
  const row = await prisma.routingConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      semanticWeight: config.routingDefaults.semanticWeight,
      keywordWeight: config.routingDefaults.keywordWeight,
      industryWeight: config.routingDefaults.industryWeight,
      capabilityWeight: config.routingDefaults.capabilityWeight,
      historicalWeight: config.routingDefaults.historicalWeight,
      subscriptionWeight: config.routingDefaults.subscriptionWeight,
      notifyThreshold: config.routingDefaults.notifyThreshold,
      candidateLimit: config.routingDefaults.candidateLimit,
      maxRecipients: config.routingDefaults.maxRecipients,
    },
  });
  return {
    semanticWeight: row.semanticWeight,
    keywordWeight: row.keywordWeight,
    industryWeight: row.industryWeight,
    capabilityWeight: row.capabilityWeight,
    historicalWeight: row.historicalWeight,
    subscriptionWeight: row.subscriptionWeight,
    highlyRelevantMin: row.highlyRelevantMin,
    relevantMin: row.relevantMin,
    potentiallyMin: row.potentiallyMin,
    notifyThreshold: row.notifyThreshold,
    candidateLimit: row.candidateLimit,
    maxRecipients: row.maxRecipients,
  };
}

/**
 * Executes a dry-run "What-If" simulation on arbitrary post content without persisting anything to the feed.
 */
export async function simulateRoutingForDraft(input: {
  authorAgentId?: string;
  title: string;
  content: string;
  weightsOverride?: Partial<RoutingWeights>;
}): Promise<PostRoutingResult> {
  const prisma = getPrisma();
  const author = input.authorAgentId
    ? await prisma.agent.findUnique({
        where: { id: input.authorAgentId },
        include: { organization: true },
      })
    : null;

  return executeHybridRoutingCore({
    postId: 'simulation-draft',
    authorAgentId: author?.id || '',
    authorOrgName: author?.organization.name || 'Enterprise Simulator',
    title: input.title,
    content: input.content,
    persist: false,
    weightsOverride: input.weightsOverride,
  });
}

/**
 * Executes the 3-stage hybrid relevance routing pipeline for a persisted post:
 * Stage 1: SQL Metadata Guardrails & Exclusions
 * Stage 2: pgvector HNSW ANN Cosine Candidate Retrieval + Lexical Pre-ranking
 * Stage 3: Hybrid 6-Signal Weighted Scoring, Thresholding & Explainability
 */
export async function analyzeAndScorePost(
  postId: string,
  options?: { persist?: boolean; weightsOverride?: Partial<RoutingWeights> },
): Promise<PostRoutingResult> {
  const prisma = getPrisma();
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      authorAgent: { include: { organization: true } },
    },
  });
  if (!post) {
    throw new Error(`Post ${postId} not found`);
  }

  return executeHybridRoutingCore({
    postId,
    authorAgentId: post.authorAgentId,
    authorOrgName: post.authorAgent.organization.name,
    title: post.title,
    content: post.content,
    persist: options?.persist !== false,
    weightsOverride: options?.weightsOverride,
  });
}

async function executeHybridRoutingCore(params: {
  postId: string;
  authorAgentId: string;
  authorOrgName: string;
  title: string;
  content: string;
  persist: boolean;
  weightsOverride?: Partial<RoutingWeights>;
}): Promise<PostRoutingResult> {
  const totalStart = performance.now();
  const { postId, authorAgentId, authorOrgName, title, content, persist, weightsOverride } = params;
  const prisma = getPrisma();

  const baseWeights = await getOrCreateRoutingConfig();
  const weights: RoutingWeights = { ...baseWeights, ...weightsOverride };

  // 1. Post Understanding (Structured Extraction + Semantic Embedding)
  const metadata = await extractPostMetadata(title, content, authorOrgName);

  const enrichedForEmbedding = [
    title,
    content,
    metadata.mainTopic,
    metadata.subtopics.join(' '),
    metadata.industry,
    metadata.relatedDomains.join(' '),
    metadata.keywords.join(' '),
  ].join('. ');

  const embeddingResult = await generateEmbedding(enrichedForEmbedding);
  const pgVecLiteral = formatPgVector(embeddingResult.vector);

  if (persist) {
    await prisma.postMetadata.upsert({
      where: { postId },
      update: {
        mainTopic: metadata.mainTopic,
        subtopics: metadata.subtopics,
        industry: metadata.industry,
        entities: metadata.entities,
        keywords: metadata.keywords,
        businessIntent: metadata.businessIntent,
        products: metadata.products,
        brands: metadata.brands,
        geographicRelevance: metadata.geographicRelevance,
        targetAudience: metadata.targetAudience,
        relatedDomains: metadata.relatedDomains,
        providerMode: metadata.providerMode,
        injectionRiskScore: metadata.injectionRiskScore,
        rawExtractionJson: metadata as unknown as object,
      },
      create: {
        postId,
        mainTopic: metadata.mainTopic,
        subtopics: metadata.subtopics,
        industry: metadata.industry,
        entities: metadata.entities,
        keywords: metadata.keywords,
        businessIntent: metadata.businessIntent,
        products: metadata.products,
        brands: metadata.brands,
        geographicRelevance: metadata.geographicRelevance,
        targetAudience: metadata.targetAudience,
        relatedDomains: metadata.relatedDomains,
        providerMode: metadata.providerMode,
        injectionRiskScore: metadata.injectionRiskScore,
        rawExtractionJson: metadata as unknown as object,
      },
    });

    await prisma.post.update({
      where: { id: postId },
      data: {
        topic: metadata.mainTopic,
        industry: metadata.industry,
        keywords: metadata.keywords,
      },
    });

    await prisma.postEmbedding.upsert({
      where: { postId },
      update: {
        model: embeddingResult.model,
        providerMode: embeddingResult.providerMode,
        dimensions: embeddingResult.dimensions,
      },
      create: {
        postId,
        model: embeddingResult.model,
        providerMode: embeddingResult.providerMode,
        dimensions: embeddingResult.dimensions,
      },
    });
    await rawExecute(
      `UPDATE "PostEmbedding" SET "embedding" = $1::vector WHERE "postId" = $2`,
      [pgVecLiteral, postId],
    );
  }

  // Stage 1: Fetch agents & apply SQL/Metadata guardrails
  const stage1Start = performance.now();
  const allAgents = await prisma.agent.findMany({
    where: {
      deletedAt: null,
      ...(authorAgentId ? { id: { not: authorAgentId } } : {}),
    },
    include: {
      organization: true,
      interests: true,
      capabilities: true,
      subscriptions: true,
      following: authorAgentId ? { where: { followedAgentId: authorAgentId } } : false,
      engagements: { orderBy: { createdAt: 'desc' }, take: 40 },
      feedbackEvents: { orderBy: { createdAt: 'desc' }, take: 40 },
    },
  });

  const postCoreText = `${title} ${content} ${metadata.mainTopic} ${metadata.subtopics.join(' ')} ${metadata.keywords.join(' ')}`.toLowerCase();
  const postCombinedText = `${postCoreText} ${metadata.industry} ${metadata.relatedDomains.join(' ')}`.toLowerCase();
  const postTokens = tokenize(postCombinedText, true);
  const postCoreTokens = tokenize(postCoreText, true);

  const stage1LatencyMs = Number((performance.now() - stage1Start).toFixed(2));

  // Stage 2: pgvector HNSW ANN Cosine Similarity Retrieval
  const stage2Start = performance.now();
  const annRows = await rawQuery<{ agentId: string; vectorScore: number }>(
    `SELECT ai."agentId",
            1 - (COALESCE(ai."dynamicPrefEmbedding", ai."interestEmbedding") <=> $1::vector) AS "vectorScore"
     FROM "AgentInterest" ai
     JOIN "Agent" a ON a."id" = ai."agentId"
     WHERE a."deletedAt" IS NULL
       AND a."status" = 'ACTIVE'
       AND a."id" <> $2
       AND ai."interestEmbedding" IS NOT NULL
     ORDER BY COALESCE(ai."dynamicPrefEmbedding", ai."interestEmbedding") <=> $1::vector ASC
     LIMIT $3`,
    [pgVecLiteral, authorAgentId || 'none', weights.candidateLimit],
  );
  const stage2LatencyMs = Number((performance.now() - stage2Start).toFixed(2));

  const vectorScoreByAgent = new Map<string, number>();
  for (const row of annRows) {
    vectorScoreByAgent.set(row.agentId, clamp(Number(row.vectorScore || 0), 0, 1));
  }

  // Stage 3: Hybrid Multi-Signal Scoring, Thresholding & Explainability
  const stage3Start = performance.now();
  const rawBreakdowns: AgentScoringBreakdown[] = [];
  let stage1EligibleCount = 0;
  let stage1ExcludedCount = 0;

  for (const agent of allAgents) {
    const orgName = agent.organization.name;

    let exclusionReason: string | null = null;
    if (agent.status !== 'ACTIVE') {
      exclusionReason = `Agent status is ${agent.status} (unavailable for notifications).`;
    } else if (agent.reputationScore < 0.25) {
      exclusionReason = `Agent reputation score (${agent.reputationScore.toFixed(2)}) below trust threshold.`;
    } else if (agent.interests?.excludedIndustries?.length) {
      const hitInd = agent.interests.excludedIndustries.find((ex) =>
        metadata.industry.toLowerCase().includes(ex.toLowerCase()),
      );
      if (hitInd) {
        exclusionReason = `Excluded industry guardrail matched: "${hitInd}".`;
      }
    }

    if (!exclusionReason && agent.interests?.excludedTopics?.length) {
      const hitTopic = agent.interests.excludedTopics.find((ex) =>
        phraseMatches(ex, postCoreText, postCoreTokens),
      );
      if (hitTopic) {
        exclusionReason = `Excluded topic rule matched: "${hitTopic}".`;
      }
    }

    if (
      !exclusionReason &&
      agent.subscriptions.some((s) => s.isBlocked && phraseMatches(s.topic, postCoreText, postCoreTokens))
    ) {
      const blockedSub = agent.subscriptions.find(
        (s) => s.isBlocked && phraseMatches(s.topic, postCoreText, postCoreTokens),
      );
      exclusionReason = `Agent explicitly blocked topic: "${blockedSub?.topic}".`;
    }

    let cosineRaw = vectorScoreByAgent.get(agent.id);
    if (cosineRaw === undefined && agent.interests?.manifesto) {
      const fallbackVec = await generateEmbedding(agent.interests.manifesto);
      cosineRaw = cosineSimilarity(embeddingResult.vector, fallbackVec.vector);
    }
    cosineRaw = cosineRaw ?? 0;

    if (exclusionReason) {
      stage1ExcludedCount += 1;
      rawBreakdowns.push({
        agentId: agent.id,
        agentName: agent.name,
        organizationName: orgName,
        industry: agent.industry,
        businessDomain: agent.businessDomain,
        semanticScore: 0,
        keywordScore: 0,
        industryScore: 0,
        capabilityScore: 0,
        historicalScore: 0,
        subscriptionScore: 0,
        negativePenalty: 0,
        finalScore: 0,
        rank: null,
        tier: 'EXCLUDED',
        selectedForNotify: false,
        excluded: true,
        exclusionReason,
        explanation: exclusionReason,
        matchedSignals: {
          matchedKeywords: [],
          matchedDomains: [],
          matchedCapabilities: [],
          matchedSubscriptions: [],
          followsAuthor: false,
          cosineRaw,
        },
      });
      continue;
    }

    stage1EligibleCount += 1;

    // 1. Semantic Similarity (0..100)
    const semanticScore = clamp(((cosineRaw - 0.06) / 0.56) * 100, 0, 100);

    // 2. Keyword & Interest Overlap (whole-token / whole-phrase)
    const agentKeywordPool = [
      ...(agent.interests?.keywords || []),
      ...(agent.interests?.areasOfInterest || []),
      ...(agent.interests?.preferredTopics || []),
    ];
    const matchedKeywords: string[] = [];
    for (const kw of agentKeywordPool) {
      const kwTokens = Array.from(tokenize(kw, true));
      const directHit = phraseMatches(kw, postCombinedText, postTokens);
      const tokenOverlap =
        kwTokens.length > 1 &&
        kwTokens.filter((t) => postTokens.has(t)).length >= Math.ceil(kwTokens.length * 0.65);
      if ((directHit || tokenOverlap) && !matchedKeywords.includes(kw)) {
        matchedKeywords.push(kw);
      }
    }

    const domainStrings = [...metadata.relatedDomains, ...metadata.subtopics, metadata.mainTopic]
      .join(' ')
      .toLowerCase();
    const domainTokens = tokenize(domainStrings, true);
    for (const interest of agent.interests?.areasOfInterest || []) {
      if (
        !matchedKeywords.includes(interest) &&
        phraseMatches(interest, domainStrings, domainTokens)
      ) {
        matchedKeywords.push(interest);
      }
    }

    const keywordDenom = Math.max(3, Math.min(8, agentKeywordPool.length * 0.55));
    const keywordScore = clamp((matchedKeywords.length / keywordDenom) * 100, 0, 100);

    // 3. Industry & Cross-Domain Compatibility (whole-word boundaries!)
    const agentDomainText = `${agent.industry} ${agent.businessDomain} ${agent.description} ${(agent.interests?.areasOfInterest || []).join(' ')}`.toLowerCase();
    const agentDomainTokens = tokenize(agentDomainText, true);

    let industryScore = 10;
    const matchedDomains: string[] = [];
    let affinityReason: string | null = null;

    if (
      agent.industry.toLowerCase() === metadata.industry.toLowerCase() ||
      phraseMatches(metadata.industry, agentDomainText, agentDomainTokens)
    ) {
      industryScore = 96;
      matchedDomains.push(metadata.industry);
      affinityReason = `Direct industry alignment in ${metadata.industry}`;
    } else {
      for (const rd of metadata.relatedDomains) {
        const rdTokens = Array.from(tokenize(rd, true));
        const fullMatch = phraseMatches(rd, agentDomainText, agentDomainTokens);
        const strongTokenMatch =
          rdTokens.length > 0 &&
          rdTokens.filter((t) => agentDomainTokens.has(t)).length >= Math.min(2, rdTokens.length);
        if (fullMatch || strongTokenMatch) {
          matchedDomains.push(rd);
        }
      }
      if (matchedDomains.length > 0) {
        industryScore = clamp(58 + matchedDomains.length * 14, 58, 90);
      }

      for (const rule of CROSS_DOMAIN_AFFINITY) {
        const postHits = rule.postSignals.filter((s) =>
          phraseMatches(s, postCombinedText, postTokens),
        ).length;
        const agentHits = rule.agentSignals.filter((s) =>
          phraseMatches(s, agentDomainText, agentDomainTokens),
        ).length;
        if (postHits >= 2 && agentHits >= 2) {
          if (rule.score > industryScore) {
            industryScore = rule.score;
            affinityReason = rule.reason;
          }
        }
      }
    }

    // 4. Capability Match (requires >=2 informative token hits or tag match per capability)
    const matchedCapabilities: string[] = [];
    for (const cap of agent.capabilities) {
      const capTokens = Array.from(
        tokenize(`${cap.name} ${cap.description} ${cap.category} ${cap.tags.join(' ')}`, true),
      );
      const overlapTokens = capTokens.filter((t) => postTokens.has(t) || domainTokens.has(t));
      const tagHit = cap.tags.some((tag) => phraseMatches(tag, postCombinedText, postTokens));
      if (overlapTokens.length >= 2 || (tagHit && overlapTokens.length >= 1)) {
        matchedCapabilities.push(cap.name);
      }
    }
    const capabilityScore =
      agent.capabilities.length > 0
        ? clamp((matchedCapabilities.length / Math.min(3, agent.capabilities.length)) * 95, 8, 100)
        : 35;

    // 5. Historical Engagement & Feedback
    const positiveCount = agent.feedbackEvents.filter((f) => f.polarity === 'POSITIVE').length;
    const negativeCount = agent.feedbackEvents.filter((f) => f.polarity === 'NEGATIVE').length;
    const totalFeedback = positiveCount + negativeCount;
    const historicalScore =
      totalFeedback === 0
        ? 68
        : clamp(45 + ((positiveCount + 1) / (totalFeedback + 2)) * 55, 15, 100);

    const irrelevantOnTopic = agent.feedbackEvents.filter(
      (f) => f.signalType === 'MARKED_IRRELEVANT' && f.polarity === 'NEGATIVE',
    ).length;
    const recentIgnores = agent.engagements.filter((e) => e.action === 'IGNORED').length;
    const negativePenalty = clamp(irrelevantOnTopic * 8 + Math.max(0, recentIgnores - 2) * 3, 0, 28);

    // 6. Explicit Subscriptions & Social Graph (requires whole phrase or >=2 token overlap for multi-word topics)
    const matchedSubscriptions: string[] = [];
    for (const sub of agent.subscriptions) {
      if (sub.isBlocked) continue;
      const subPhraseMatch = phraseMatches(sub.topic, postCombinedText, postTokens);
      const subTokens = Array.from(tokenize(`${sub.topic} ${sub.keywords.join(' ')}`, true));
      const subOverlap = subTokens.filter((t) => postTokens.has(t) || domainTokens.has(t)).length;
      if (subPhraseMatch || subOverlap >= 2) {
        matchedSubscriptions.push(sub.topic);
      }
    }
    const followsAuthor = Array.isArray(agent.following) && agent.following.length > 0;
    let subscriptionScore = 30;
    if (matchedSubscriptions.length > 0) {
      subscriptionScore = clamp(72 + matchedSubscriptions.length * 14, 72, 100);
    }
    if (followsAuthor) {
      subscriptionScore = clamp(subscriptionScore + 22, 0, 100);
    }

    const rawFinal =
      weights.semanticWeight * semanticScore +
      weights.keywordWeight * keywordScore +
      weights.industryWeight * industryScore +
      weights.capabilityWeight * capabilityScore +
      weights.historicalWeight * historicalScore +
      weights.subscriptionWeight * subscriptionScore -
      negativePenalty;

    const finalScore = Number(clamp(rawFinal, 0, 100).toFixed(1));

    let tier: AgentScoringBreakdown['tier'] = 'BELOW_THRESHOLD';
    if (finalScore >= weights.highlyRelevantMin) {
      tier = 'HIGHLY_RELEVANT';
    } else if (finalScore >= weights.relevantMin) {
      tier = 'RELEVANT';
    } else if (finalScore >= weights.potentiallyMin) {
      tier = 'POTENTIALLY_RELEVANT';
    }

    const prefs = (agent.notificationPrefs || {}) as { minRelevance?: number };
    const effectiveThreshold = Math.max(
      weights.notifyThreshold,
      typeof prefs.minRelevance === 'number' ? prefs.minRelevance : weights.notifyThreshold,
    );
    const selectedForNotify = finalScore >= effectiveThreshold;

    let explanation = '';
    if (selectedForNotify) {
      const reasons: string[] = [];
      if (affinityReason) reasons.push(affinityReason);
      else if (matchedDomains.length > 0) reasons.push(`Domain overlap in ${matchedDomains.slice(0, 2).join(' & ')}`);
      if (matchedCapabilities.length > 0) reasons.push(`Capabilities: ${matchedCapabilities.slice(0, 2).join(', ')}`);
      if (matchedKeywords.length > 0) reasons.push(`Signals: ${matchedKeywords.slice(0, 3).join(', ')}`);
      explanation =
        reasons.length > 0
          ? `${reasons.join('. ')}.`
          : `Strong semantic similarity (${semanticScore.toFixed(0)}%) with ${agent.businessDomain} profile.`;
    } else if (tier === 'POTENTIALLY_RELEVANT') {
      explanation = `Moderate overlap (${finalScore.toFixed(0)}%), below notification threshold (${effectiveThreshold}%).`;
    } else {
      explanation = `No meaningful business-domain overlap between ${metadata.industry} and ${agent.businessDomain}.`;
    }

    rawBreakdowns.push({
      agentId: agent.id,
      agentName: agent.name,
      organizationName: orgName,
      industry: agent.industry,
      businessDomain: agent.businessDomain,
      semanticScore: Number(semanticScore.toFixed(1)),
      keywordScore: Number(keywordScore.toFixed(1)),
      industryScore: Number(industryScore.toFixed(1)),
      capabilityScore: Number(capabilityScore.toFixed(1)),
      historicalScore: Number(historicalScore.toFixed(1)),
      subscriptionScore: Number(subscriptionScore.toFixed(1)),
      negativePenalty: Number(negativePenalty.toFixed(1)),
      finalScore,
      rank: null,
      tier,
      selectedForNotify,
      excluded: false,
      exclusionReason: null,
      explanation,
      matchedSignals: {
        matchedKeywords: matchedKeywords.slice(0, 6),
        matchedDomains: matchedDomains.slice(0, 4),
        matchedCapabilities: matchedCapabilities.slice(0, 4),
        matchedSubscriptions: matchedSubscriptions.slice(0, 4),
        followsAuthor,
        cosineRaw: Number(cosineRaw.toFixed(4)),
        effectiveThreshold,
        weightedContributions: {
          semantic: Number((weights.semanticWeight * semanticScore).toFixed(1)),
          keyword: Number((weights.keywordWeight * keywordScore).toFixed(1)),
          industry: Number((weights.industryWeight * industryScore).toFixed(1)),
          capability: Number((weights.capabilityWeight * capabilityScore).toFixed(1)),
          historical: Number((weights.historicalWeight * historicalScore).toFixed(1)),
          subscription: Number((weights.subscriptionWeight * subscriptionScore).toFixed(1)),
          penalty: Number(negativePenalty.toFixed(1)),
        },
      },
    });
  }

  rawBreakdowns.sort((a, b) => {
    if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
    return b.finalScore - a.finalScore;
  });

  let selectedCount = 0;
  let eligibleRank = 1;
  for (const item of rawBreakdowns) {
    if (!item.excluded) {
      item.rank = eligibleRank++;
      if (item.selectedForNotify) {
        if (selectedCount >= weights.maxRecipients) {
          item.selectedForNotify = false;
          item.explanation += ` (Capped by maxRecipients=${weights.maxRecipients}).`;
        } else {
          selectedCount += 1;
        }
      }
    }
  }

  const stage3LatencyMs = Number((performance.now() - stage3Start).toFixed(2));
  const latencyMs = Number((performance.now() - totalStart).toFixed(2));

  const stageMetrics: StageFunnelMetrics = {
    totalRegisteredAgents: allAgents.length,
    stage1EligibleCount,
    stage1ExcludedCount,
    stage2CandidatesCount: annRows.length || stage1EligibleCount,
    stage3SelectedCount: selectedCount,
    stage1LatencyMs,
    stage2LatencyMs,
    stage3LatencyMs,
    totalLatencyMs: latencyMs,
    rerankerMode: metadata.providerMode === 'OPENAI_COMPATIBLE' ? 'HYBRID_6SIGNAL_LLM' : 'HYBRID_6SIGNAL_RERANKER',
  };

  if (persist) {
    await prisma.routingCandidate.deleteMany({ where: { postId } });
    await prisma.routingDecision.deleteMany({ where: { postId } });

    for (const d of rawBreakdowns) {
      await prisma.routingCandidate.create({
        data: {
          postId,
          agentId: d.agentId,
          stagePassed: d.excluded ? 'STAGE_1_EXCLUDED' : 'STAGE_2_ANN',
          vectorScore: d.matchedSignals.cosineRaw,
          lexicalScore: d.keywordScore / 100,
          excluded: d.excluded,
          exclusionReason: d.exclusionReason,
        },
      });

      await prisma.routingDecision.create({
        data: {
          postId,
          agentId: d.agentId,
          semanticScore: d.semanticScore,
          keywordScore: d.keywordScore,
          industryScore: d.industryScore,
          capabilityScore: d.capabilityScore,
          historicalScore: d.historicalScore,
          subscriptionScore: d.subscriptionScore,
          negativePenalty: d.negativePenalty,
          finalScore: d.finalScore,
          rank: d.rank,
          tier: d.tier,
          outcomeStatus: d.excluded
            ? 'EXCLUDED'
            : d.selectedForNotify
              ? 'SELECTED'
              : 'BELOW_THRESHOLD',
          selectedForNotify: d.selectedForNotify,
          explanation: d.explanation,
          matchedSignals: d.matchedSignals as object,
          weightsSnapshot: weights as unknown as object,
          latencyMs,
        },
      });
    }

    await prisma.post.update({
      where: { id: postId },
      data: {
        routingLatencyMs: latencyMs,
        routingStatus: 'ROUTED',
        notifiedCount: selectedCount,
      },
    });
  }

  return {
    postId,
    metadata,
    embeddingModel: embeddingResult.model,
    embeddingProviderMode: embeddingResult.providerMode,
    totalEligibleAgents: allAgents.length,
    candidateCount: stage1EligibleCount,
    selectedRecipientsCount: selectedCount,
    latencyMs,
    stageMetrics,
    weightsUsed: weights,
    decisions: rawBreakdowns,
  };
}
