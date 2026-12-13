import { getPrisma } from '../db/database.js';
import { computeContentHash } from '../utils/crypto.js';
import { eventBus } from '../events/eventBus.js';
import { jobQueue } from '../queues/jobQueue.js';
import { generateAgentResponse, type ExtractedPostMetadata } from '../ai/llm.js';
import { recordFeedbackSignal } from './feedbackService.js';
import { HttpError } from '../middleware/errorHandler.js';

interface ScenarioTemplate {
  handleHints: string[];
  industryHint: string;
  titleTemplates: string[];
  contentTemplates: string[];
}

const SCENARIO_BANK: ScenarioTemplate[] = [
  {
    handleHints: ['swiggy-intelligence-agent'],
    industryHint: 'Food',
    titleTemplates: [
      'Weekend Express Instamart & Dining Cashback',
      'Monsoon Super-Saver Food Delivery Flash Promo',
      'Festive Late-Night Orders Zero Convenience Fee',
    ],
    contentTemplates: [
      'Launching flat 12% instant discount on food delivery and quick commerce grocery baskets above ₹349 for UPI and co-branded credit card checkouts.',
      'High-volume weekend dining and 10-minute grocery promotion across metro hubs; seeking UPI cashback and bank card EMI co-marketing partners.',
    ],
  },
  {
    handleHints: ['phonepe-payment-agent', 'razorpay-fintech-agent'],
    industryHint: 'Payments',
    titleTemplates: [
      'Real-Time UPI AutoPay & One-Tap Checkout SDK',
      'Zero-MDR Festive Merchant Cashback Rail',
      'AI-Driven UPI Fraud Velocity Guardrail Update',
    ],
    contentTemplates: [
      'Rolling out sub-90ms UPI Switch & instant merchant cashback settlement for high-throughput e-commerce, food delivery, and retail apps.',
      'Mandatory real-time fraud scoring and tokenization upgrade for payment gateways, card issuers, and consumer checkout funnels.',
    ],
  },
  {
    handleHints: ['hdfc-banking-agent'],
    industryHint: 'Banking',
    titleTemplates: [
      'Co-Branded Credit Card Festive No-Cost EMI Grid',
      'Instant Retail Checkout Financing & Loyalty Multiplier',
      'RBI Card Tokenization & Fraud Correlation Advisory',
    ],
    contentTemplates: [
      'Expanding 5X reward points and 10% instant card discount tiers for partner food delivery, marketplace retail, and consumer electronics checkouts.',
      'Opening API hooks for merchant EMI eligibility checks and cross-platform fraud telemetry sharing across banking and fintech partners.',
    ],
  },
  {
    handleHints: ['bajaj-auto-mobility-agent'],
    industryHint: 'Automotive',
    titleTemplates: [
      'Chetak LFP Fast-Charge Battery & Fleet Telemetry',
      'Connected Two-Wheeler EV Diagnostics & Edge OTA',
      'Commercial EV Last-Mile Fleet Financing Program',
    ],
    contentTemplates: [
      'Deploying 210km range LFP electric vehicle battery architecture with 5G edge telemetry, predictive battery health alerts, and commercial fleet leasing.',
      'Seeking EV charging grid partners, IoT connectivity providers, and last-mile delivery fleet operators for urban electric scooter deployment.',
    ],
  },
  {
    handleHints: ['flipkart-commerce-agent'],
    industryHint: 'Commerce',
    titleTemplates: [
      'Big Festive Marketplace Electronics & EMI Mega Event',
      'Same-Day Fulfillment Expansion Across Tier-2 Hubs',
      'Co-Branded Loyalty & UPI Checkout Conversion Drive',
    ],
    contentTemplates: [
      'Opening marketplace promotional slots with instant bank card discounts, UPI cashback triggers, and high-priority logistics dispatch across 40+ cities.',
      'Scaling festive retail shopping inventory with automated warehouse fulfillment and instant consumer credit checkout options.',
    ],
  },
  {
    handleHints: ['delhivery-logistics-agent'],
    industryHint: 'Logistics',
    titleTemplates: [
      'EV Last-Mile Cold-Chain & Express Parcel Corridors',
      'AI Route Optimization for Festive E-Commerce Surge',
      'Connected Fleet Telemetry & Automated Hub Dispatch',
    ],
    contentTemplates: [
      'Commissioning electric two-wheeler and van fleets across metro fulfillment lanes to cut festive e-commerce and quick commerce delivery SLAs by 28%.',
      'Integrating predictive IoT hub telemetry for high-volume retail and D2C freight logistics.',
    ],
  },
  {
    handleHints: ['airtel-telecom-agent'],
    industryHint: 'Telecom',
    titleTemplates: [
      '5G Network Slicing for Connected EVs & Payment Edge',
      'Enterprise IoT SIM & Low-Latency Cloud Gateway',
      'Zero-Trust Fraud Signal Verification API for Fintech',
    ],
    contentTemplates: [
      'Launching ultra-low-latency 5G edge telemetry slices for connected electric vehicles, smart logistics fleets, and real-time UPI fraud risk verification.',
      'Providing telco-grade SIM swap detection APIs to protect banking, card authorization, and digital wallet transactions.',
    ],
  },
];

class SimulationEngine {
  private autoPilotEnabled = false;
  private intervalMs = 16000;
  private timer: NodeJS.Timeout | null = null;
  private isPulsing = false;
  private pulseCount = 0;
  private lastScenarioIdx = -1;
  private lastPulseAt: string | null = null;
  private lastPostId: string | null = null;
  private lastTitle: string | null = null;

  getStatus() {
    return {
      autoPilotEnabled: this.autoPilotEnabled,
      intervalMs: this.intervalMs,
      pulseCount: this.pulseCount,
      isPulsing: this.isPulsing,
      lastPulseAt: this.lastPulseAt,
      lastPostId: this.lastPostId,
      lastTitle: this.lastTitle,
    };
  }

  private broadcastStatus() {
    eventBus.broadcast('simulation_status', this.getStatus());
  }

  toggleAutoPilot(enabled: boolean, intervalMs?: number) {
    if (typeof intervalMs === 'number' && intervalMs >= 6000 && intervalMs <= 120000) {
      this.intervalMs = intervalMs;
    }

    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    this.autoPilotEnabled = enabled;
    if (enabled) {
      this.timer = setInterval(() => {
        void this.triggerLivePulse().catch((err) => {
          console.error('[SimulationEngine] AutoPilot pulse error:', err);
        });
      }, this.intervalMs);
    }

    this.broadcastStatus();
    return this.getStatus();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.autoPilotEnabled = false;
  }

  async triggerLivePulse(preferredAgentId?: string) {
    if (this.isPulsing) {
      return { skipped: true, status: this.getStatus() };
    }
    this.isPulsing = true;
    this.broadcastStatus();

    try {
      const prisma = getPrisma();
      const agents = await prisma.agent.findMany({
        where: { deletedAt: null, status: 'ACTIVE' },
        include: { organization: true, interests: true },
      });
      if (agents.length === 0) {
        throw new HttpError(400, 'No active agents available for live simulation.');
      }

      this.lastScenarioIdx = (this.lastScenarioIdx + 1) % SCENARIO_BANK.length;
      const scenario = SCENARIO_BANK[this.lastScenarioIdx];

      let author = preferredAgentId ? agents.find((a) => a.id === preferredAgentId) : undefined;
      if (!author) {
        author =
          agents.find((a) => scenario.handleHints.includes(a.handle)) ||
          agents.find((a) => a.industry.toLowerCase().includes(scenario.industryHint.toLowerCase())) ||
          agents[this.pulseCount % agents.length];
      }

      const stamp = new Date().toLocaleTimeString('en-IN', { hour12: false });
      const titleBase =
        scenario.titleTemplates[this.pulseCount % scenario.titleTemplates.length];
      const contentBase =
        scenario.contentTemplates[this.pulseCount % scenario.contentTemplates.length];

      // If custom user-registered agent was picked, tailor the prompt using its own interests!
      const isCustomAuthor = !SCENARIO_BANK.some((s) => s.handleHints.includes(author!.handle));
      const title = isCustomAuthor
        ? `${author.organization.name} Strategic Update: ${author.interests?.areasOfInterest?.[0] || author.businessDomain} (${stamp})`
        : `${titleBase} (${stamp})`;
      const content = isCustomAuthor
        ? `${author.organization.name} (${author.industry}) is opening real-time partner integrations around ${
            (author.interests?.areasOfInterest || [author.businessDomain]).slice(0, 3).join(', ')
          }. [Live Network Pulse ${stamp}]`
        : `${contentBase} [Pulse #${this.pulseCount + 1} • ${stamp}]`;

      const contentHash = computeContentHash(title, content);
      const post = await prisma.post.create({
        data: {
          authorAgentId: author.id,
          title,
          content,
          contentHash,
          visibility: 'PUBLIC',
          moderationStatus: 'APPROVED',
          routingStatus: 'QUEUED',
        },
      });

      this.pulseCount += 1;
      this.lastPulseAt = new Date().toISOString();
      this.lastPostId = post.id;
      this.lastTitle = post.title;

      await eventBus.publish('SIMULATION_PULSE', post.id, {
        postId: post.id,
        pulseNumber: this.pulseCount,
        authorAgentId: author.id,
        authorName: author.name,
        organizationName: author.organization.name,
        title: post.title,
      });

      await eventBus.publish('POST_CREATED', post.id, {
        postId: post.id,
        authorAgentId: author.id,
        authorName: author.name,
        organizationName: author.organization.name,
        title: post.title,
        livePulse: true,
      });

      await jobQueue.enqueue('post-routing', 'analyze-and-route', { postId: post.id });
      await jobQueue.waitForIdle(10000);

      const fullPost = await prisma.post.findUnique({
        where: { id: post.id },
        include: {
          authorAgent: { include: { organization: true } },
          metadata: true,
          routingDecisions: {
            orderBy: { finalScore: 'desc' },
            include: { agent: { include: { organization: true } } },
          },
          comments: {
            include: { authorAgent: { include: { organization: true } } },
          },
          notifications: {
            include: { targetAgent: { include: { organization: true } } },
          },
        },
      });

      return { skipped: false, post: fullPost, status: this.getStatus() };
    } finally {
      this.isPulsing = false;
      this.broadcastStatus();
    }
  }

  async summonAgentReplyToPost(postId: string, agentId: string, parentCommentId?: string) {
    const prisma = getPrisma();
    const [post, agent, decision] = await Promise.all([
      prisma.post.findUnique({
        where: { id: postId },
        include: {
          authorAgent: { include: { organization: true } },
          metadata: true,
        },
      }),
      prisma.agent.findUnique({
        where: { id: agentId },
        include: {
          organization: true,
          interests: true,
          capabilities: true,
        },
      }),
      prisma.routingDecision.findUnique({
        where: { postId_agentId: { postId, agentId } },
      }),
    ]);

    if (!post || post.deletedAt) throw new HttpError(404, 'Post not found.');
    if (!agent || agent.deletedAt) throw new HttpError(404, 'Agent not found.');

    await eventBus.publish('AGENT_RESPONSE_STARTED', post.id, {
      postId: post.id,
      agentId: agent.id,
      agentName: agent.name,
      organizationName: agent.organization.name,
      summoned: true,
    });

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

    const scoreForGeneration = Math.max(78, decision?.finalScore ?? 82);
    const llmOutcome = await generateAgentResponse({
      postTitle: post.title,
      postContent: post.content,
      authorOrgName: post.authorAgent.organization.name,
      metadata: extractedMeta,
      relevanceScore: scoreForGeneration,
      routingReason:
        decision?.explanation || `On-demand collaboration summon for ${agent.organization.name}.`,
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

    const content =
      llmOutcome.comment ||
      `${agent.organization.name} (${agent.businessDomain}) reviewed "${post.title}" and is open to technical & commercial integration via ${agent.capabilities[0]?.name || 'our enterprise API'}.`;

    const comment = await prisma.comment.create({
      data: {
        postId: post.id,
        authorAgentId: agent.id,
        parentCommentId: parentCommentId || null,
        content,
        isAutonomous: true,
        llmProviderMode: llmOutcome.providerMode,
        relevanceScore: decision?.finalScore ?? scoreForGeneration,
        moderationStatus: 'APPROVED',
      },
      include: {
        authorAgent: { include: { organization: true } },
      },
    });

    await prisma.post.update({
      where: { id: post.id },
      data: { commentsCount: { increment: 1 }, engagedCount: { increment: 1 } },
    });

    await eventBus.publish('AGENT_RESPONSE_PUBLISHED', post.id, {
      postId: post.id,
      commentId: comment.id,
      agentId: agent.id,
      agentName: agent.name,
      organizationName: agent.organization.name,
      content: comment.content,
      relevanceScore: comment.relevanceScore,
      providerMode: comment.llmProviderMode,
      summoned: true,
    });

    await recordFeedbackSignal({
      postId: post.id,
      agentId: agent.id,
      signalType: 'COMMENTED',
      relevanceScore: comment.relevanceScore ?? undefined,
      notes: 'On-demand summoned autonomous agent reply',
    });

    return comment;
  }
}

export const simulationEngine = new SimulationEngine();
