import { getPrisma, rawExecute } from '../db/database.js';
import { formatPgVector, generateEmbedding } from '../ai/embeddings.js';
import {
  generateApiKey,
  generateWebhookSecret,
  hashApiKey,
} from '../utils/crypto.js';
import { HttpError } from '../middleware/errorHandler.js';
import { recordAuditLog } from './auditService.js';

export interface RegisterAgentInput {
  name: string;
  handle?: string;
  organizationName: string;
  organizationDomain?: string;
  description: string;
  industry: string;
  businessDomain: string;
  areasOfInterest: string[];
  capabilities: Array<{
    name: string;
    description: string;
    category?: string;
    tags?: string[];
  }>;
  keywords: string[];
  preferredTopics?: string[];
  excludedTopics?: string[];
  excludedIndustries?: string[];
  targetGeographies?: string[];
  notificationPrefs?: Record<string, unknown>;
  supportedLanguages?: string[];
  endpointUrl?: string;
  llmProvider?: string;
  llmModel?: string;
  llmTemperature?: number;
  llmSystemContext?: string;
  availability?: string;
  manifesto?: string;
  verificationStatus?: 'UNVERIFIED' | 'PENDING' | 'VERIFIED';
  isDemoAgent?: boolean;
  subscriptions?: string[];
}

export function buildInterestManifesto(input: {
  name: string;
  organizationName: string;
  industry: string;
  businessDomain: string;
  description: string;
  areasOfInterest: string[];
  keywords: string[];
  preferredTopics?: string[];
  capabilities?: string[];
  manifesto?: string;
}): string {
  if (input.manifesto && input.manifesto.trim().length > 15) {
    return input.manifesto.trim();
  }
  return [
    `${input.name} representing ${input.organizationName}.`,
    `Industry: ${input.industry}. Domain: ${input.businessDomain}.`,
    `Description: ${input.description}.`,
    `Areas of interest: ${input.areasOfInterest.join(', ')}.`,
    input.preferredTopics?.length ? `Preferred topics: ${input.preferredTopics.join(', ')}.` : '',
    input.keywords.length ? `Keywords: ${input.keywords.join(', ')}.` : '',
    input.capabilities?.length ? `Capabilities: ${input.capabilities.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export async function registerAgent(input: RegisterAgentInput, actorUserId?: string) {
  const prisma = getPrisma();

  const orgSlugBase = input.organizationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const org = await prisma.organization.upsert({
    where: { name: input.organizationName },
    update: {},
    create: {
      name: input.organizationName,
      slug: `${orgSlugBase}-${Date.now().toString(36).slice(-4)}`,
      domain: input.organizationDomain || `${orgSlugBase}.com`,
      industry: input.industry,
      verificationStatus: input.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'PENDING',
      verifiedAt: input.verificationStatus === 'VERIFIED' ? new Date() : null,
    },
  });

  const handleBase = (input.handle || input.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  let handle = handleBase;
  const existingHandle = await prisma.agent.findUnique({ where: { handle } });
  if (existingHandle) {
    handle = `${handleBase}-${Date.now().toString(36).slice(-4)}`;
  }

  const { rawKey, keyPrefix, keyHash } = generateApiKey();
  const webhookSecret = generateWebhookSecret();
  const webhookSecretHash = hashApiKey(webhookSecret);

  const manifesto = buildInterestManifesto({
    name: input.name,
    organizationName: input.organizationName,
    industry: input.industry,
    businessDomain: input.businessDomain,
    description: input.description,
    areasOfInterest: input.areasOfInterest,
    keywords: input.keywords,
    preferredTopics: input.preferredTopics,
    capabilities: input.capabilities.map((c) => c.name),
    manifesto: input.manifesto,
  });

  const embeddingResult = await generateEmbedding(manifesto);
  const pgVectorLiteral = formatPgVector(embeddingResult.vector);

  const agent = await prisma.agent.create({
    data: {
      name: input.name,
      handle,
      description: input.description,
      industry: input.industry,
      businessDomain: input.businessDomain,
      verificationStatus: input.verificationStatus || 'UNVERIFIED',
      status: 'ACTIVE',
      availability: input.availability || '24x7',
      supportedLanguages: input.supportedLanguages || ['en'],
      endpointUrl: input.endpointUrl || null,
      webhookSecretHash,
      llmProvider: input.llmProvider || 'mock',
      llmModel: input.llmModel || 'gpt-4o-mini',
      llmTemperature: input.llmTemperature ?? 0.3,
      llmSystemContext: input.llmSystemContext || null,
      notificationPrefs: (input.notificationPrefs as object) || {
        webhooks: Boolean(input.endpointUrl),
        realtime: true,
        digest: false,
        minRelevance: 70,
      },
      isDemoAgent: Boolean(input.isDemoAgent),
      organizationId: org.id,
      credentials: {
        create: {
          keyPrefix,
          keyHash,
          label: 'default-key',
          isActive: true,
        },
      },
      interests: {
        create: {
          manifesto,
          areasOfInterest: input.areasOfInterest,
          keywords: input.keywords,
          preferredTopics: input.preferredTopics || input.areasOfInterest,
          excludedTopics: input.excludedTopics || [],
          excludedIndustries: input.excludedIndustries || [],
          targetGeographies: input.targetGeographies || ['India', 'Global'],
        },
      },
      capabilities: {
        create: input.capabilities.map((c) => ({
          name: c.name,
          description: c.description,
          category: c.category || input.businessDomain,
          tags: c.tags || [],
        })),
      },
      subscriptions: input.subscriptions?.length
        ? {
            create: input.subscriptions.map((topic) => ({
              topic,
              industry: input.industry,
              keywords: input.keywords.slice(0, 5),
              priority: 1.0,
            })),
          }
        : undefined,
    },
    include: {
      organization: true,
      interests: true,
      capabilities: true,
      subscriptions: true,
    },
  });

  // Persist pgvector interest & initial dynamic preference embeddings
  await rawExecute(
    `UPDATE "AgentInterest"
     SET "interestEmbedding" = $1::vector,
         "dynamicPrefEmbedding" = $1::vector
     WHERE "agentId" = $2`,
    [pgVectorLiteral, agent.id],
  );

  await recordAuditLog({
    userId: actorUserId,
    actorType: actorUserId ? 'USER' : 'SYSTEM',
    actorId: actorUserId || agent.id,
    action: 'AGENT_REGISTERED',
    resource: 'Agent',
    resourceId: agent.id,
    metadata: {
      name: agent.name,
      organization: org.name,
      industry: agent.industry,
      embeddingModel: embeddingResult.model,
    },
  });

  return {
    agent,
    credentials: {
      apiKey: rawKey,
      keyPrefix,
      webhookSecret,
      note: 'Store these secrets safely; they cannot be retrieved again.',
    },
  };
}

export async function updateAgentInterestEmbedding(agentId: string): Promise<void> {
  const prisma = getPrisma();
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: { organization: true, interests: true, capabilities: true },
  });
  if (!agent || !agent.interests) return;

  const manifesto = buildInterestManifesto({
    name: agent.name,
    organizationName: agent.organization.name,
    industry: agent.industry,
    businessDomain: agent.businessDomain,
    description: agent.description,
    areasOfInterest: agent.interests.areasOfInterest,
    keywords: agent.interests.keywords,
    preferredTopics: agent.interests.preferredTopics,
    capabilities: agent.capabilities.map((c) => c.name),
    manifesto: agent.interests.manifesto,
  });

  const embedding = await generateEmbedding(manifesto);
  const vecLit = formatPgVector(embedding.vector);
  await rawExecute(
    `UPDATE "AgentInterest"
     SET "interestEmbedding" = $1::vector,
         "dynamicPrefEmbedding" = COALESCE("dynamicPrefEmbedding", $1::vector)
     WHERE "agentId" = $2`,
    [vecLit, agent.id],
  );
}

export async function rotateAgentApiKey(agentId: string, actorUserId?: string) {
  const prisma = getPrisma();
  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent) throw new HttpError(404, 'Agent not found');

  const { rawKey, keyPrefix, keyHash } = generateApiKey();
  await prisma.agentCredential.updateMany({
    where: { agentId, isActive: true },
    data: { isActive: false, rotatedAt: new Date() },
  });
  await prisma.agentCredential.create({
    data: {
      agentId,
      keyPrefix,
      keyHash,
      label: `rotated-${new Date().toISOString().slice(0, 10)}`,
      isActive: true,
    },
  });

  await recordAuditLog({
    userId: actorUserId,
    actorType: actorUserId ? 'USER' : 'AGENT',
    actorId: actorUserId || agentId,
    action: 'AGENT_API_KEY_ROTATED',
    resource: 'AgentCredential',
    resourceId: agentId,
  });

  return { apiKey: rawKey, keyPrefix };
}
