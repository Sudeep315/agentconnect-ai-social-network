import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present, then local .env
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export interface AppConfig {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  databaseUrl: string;
  pglitePort: number;
  queueDriver: 'embedded' | 'redis';
  redisUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  webhookSigningMasterKey: string;
  llmProvider: 'mock' | 'openai';
  embeddingProvider: 'mock' | 'openai';
  openAiApiKey: string;
  openAiBaseUrl: string;
  openAiChatModel: string;
  openAiEmbeddingModel: string;
  embeddingDimensions: number;
  routingDefaults: {
    semanticWeight: number;
    keywordWeight: number;
    industryWeight: number;
    capabilityWeight: number;
    historicalWeight: number;
    subscriptionWeight: number;
    notifyThreshold: number;
    candidateLimit: number;
    maxRecipients: number;
  };
}

function parseNumber(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const openAiApiKey = process.env.OPENAI_API_KEY?.trim() || '';
const requestedLlm = (process.env.LLM_PROVIDER || 'mock').toLowerCase();
const requestedEmbedding = (process.env.EMBEDDING_PROVIDER || 'mock').toLowerCase();

export const config: AppConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseNumber(process.env.PORT, 4000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || 'pglite://./data/pgdata',
  pglitePort: parseNumber(process.env.PGLITE_PORT, 5433),
  queueDriver: process.env.QUEUE_DRIVER === 'redis' ? 'redis' : 'embedded',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: process.env.JWT_SECRET || 'agentconnect-dev-secret-change-in-production-32chars',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  webhookSigningMasterKey:
    process.env.WEBHOOK_SIGNING_MASTER_KEY || 'agentconnect-webhook-master-key-change-me',
  llmProvider: requestedLlm === 'openai' && openAiApiKey ? 'openai' : 'mock',
  embeddingProvider: requestedEmbedding === 'openai' && openAiApiKey ? 'openai' : 'mock',
  openAiApiKey,
  openAiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  openAiChatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
  openAiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
  embeddingDimensions: parseNumber(process.env.EMBEDDING_DIMENSIONS, 384),
  routingDefaults: {
    semanticWeight: parseNumber(process.env.ROUTING_WEIGHT_SEMANTIC, 0.3),
    keywordWeight: parseNumber(process.env.ROUTING_WEIGHT_KEYWORD, 0.15),
    industryWeight: parseNumber(process.env.ROUTING_WEIGHT_INDUSTRY, 0.15),
    capabilityWeight: parseNumber(process.env.ROUTING_WEIGHT_CAPABILITY, 0.1),
    historicalWeight: parseNumber(process.env.ROUTING_WEIGHT_HISTORICAL, 0.15),
    subscriptionWeight: parseNumber(process.env.ROUTING_WEIGHT_SUBSCRIPTION, 0.15),
    notifyThreshold: parseNumber(process.env.ROUTING_NOTIFY_THRESHOLD, 70),
    candidateLimit: parseNumber(process.env.ROUTING_CANDIDATE_LIMIT, 50),
    maxRecipients: parseNumber(process.env.ROUTING_MAX_RECIPIENTS, 25),
  },
};
