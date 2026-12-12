import OpenAI from 'openai';
import { config } from '../config/env.js';

export interface EmbeddingResult {
  vector: number[];
  model: string;
  providerMode: 'OPENAI_COMPATIBLE' | 'MOCK_LOCAL_SEMANTIC';
  dimensions: number;
}

interface ConceptAxis {
  name: string;
  terms: Record<string, number>;
  bridges?: Record<string, number>;
}

const CONCEPT_AXES: ConceptAxis[] = [
  {
    name: 'digital_payments',
    terms: {
      upi: 1.0,
      payment: 0.95,
      payments: 0.95,
      pay: 0.7,
      wallet: 0.85,
      gateway: 0.85,
      checkout: 0.9,
      merchant: 0.75,
      transaction: 0.8,
      transactions: 0.8,
      qr: 0.75,
      npci: 0.9,
      rupay: 0.85,
      fintech: 0.85,
      settlement: 0.75,
      remittance: 0.7,
    },
    bridges: { consumer_offers: 0.4, banking_cards: 0.45 },
  },
  {
    name: 'consumer_offers',
    terms: {
      cashback: 1.0,
      discount: 1.0,
      discounts: 1.0,
      off: 0.75,
      offer: 0.95,
      offers: 0.95,
      promo: 0.9,
      promotion: 0.9,
      promotional: 0.9,
      promotions: 0.9,
      coupon: 0.85,
      voucher: 0.85,
      deal: 0.8,
      deals: 0.8,
      reward: 0.85,
      rewards: 0.85,
      savings: 0.75,
      sale: 0.85,
      festival: 0.9,
      festive: 0.9,
      diwali: 0.95,
      holi: 0.85,
      holiday: 0.8,
      bogo: 0.8,
      flat: 0.45,
    },
    bridges: { digital_payments: 0.48, banking_cards: 0.42, ecommerce_retail: 0.38 },
  },
  {
    name: 'banking_cards',
    terms: {
      bank: 1.0,
      banking: 1.0,
      credit: 0.95,
      card: 0.9,
      cards: 0.9,
      debit: 0.85,
      emi: 0.85,
      loan: 0.8,
      loans: 0.8,
      lending: 0.8,
      finance: 0.85,
      financial: 0.85,
      consumer: 0.55,
      wealth: 0.75,
      deposit: 0.75,
      mortgage: 0.75,
      bfsi: 0.9,
      treasury: 0.75,
    },
    bridges: { digital_payments: 0.45, consumer_offers: 0.35, fraud_risk: 0.35 },
  },
  {
    name: 'food_delivery',
    terms: {
      food: 1.0,
      delivery: 0.95,
      deliveries: 0.95,
      restaurant: 0.9,
      restaurants: 0.9,
      meal: 0.85,
      meals: 0.85,
      grocery: 0.85,
      groceries: 0.85,
      dining: 0.85,
      quick: 0.5,
      instamart: 0.9,
      takeaway: 0.8,
      kitchen: 0.7,
      order: 0.65,
      orders: 0.65,
      hyperlocal: 0.8,
    },
    bridges: { consumer_offers: 0.35, digital_payments: 0.3, logistics_supply: 0.35 },
  },
  {
    name: 'ecommerce_retail',
    terms: {
      ecommerce: 1.0,
      retail: 0.95,
      marketplace: 0.95,
      shopping: 0.9,
      shop: 0.8,
      cart: 0.75,
      seller: 0.8,
      sellers: 0.8,
      fashion: 0.75,
      electronics: 0.8,
      apparel: 0.75,
      online: 0.65,
      d2c: 0.85,
      merchandise: 0.8,
      catalog: 0.7,
      commerce: 0.9,
      consumer: 0.55,
    },
    bridges: { consumer_offers: 0.4, digital_payments: 0.35, logistics_supply: 0.35 },
  },
  {
    name: 'electric_vehicles',
    terms: {
      ev: 1.0,
      evs: 1.0,
      electric: 0.95,
      vehicle: 0.95,
      vehicles: 0.95,
      automobile: 1.0,
      automotive: 1.0,
      auto: 0.85,
      mobility: 0.95,
      scooter: 0.95,
      scooters: 0.95,
      motorcycle: 0.9,
      motorcycles: 0.9,
      twowheeler: 0.95,
      wheeler: 0.85,
      chetak: 0.95,
      pulsar: 0.9,
      chassis: 0.8,
      drivetrain: 0.85,
      motor: 0.8,
    },
    bridges: { battery_energy: 0.55, auto_manufacturing: 0.55, sustainability_esg: 0.35 },
  },
  {
    name: 'battery_energy',
    terms: {
      battery: 1.0,
      batteries: 1.0,
      lithium: 0.95,
      charging: 0.9,
      charger: 0.9,
      chargers: 0.9,
      kwh: 0.9,
      range: 0.55,
      cell: 0.65,
      cells: 0.7,
      powertrain: 0.9,
      energy: 0.8,
      swapping: 0.85,
      thermal: 0.75,
      bms: 0.85,
    },
    bridges: { electric_vehicles: 0.55, sustainability_esg: 0.4 },
  },
  {
    name: 'auto_manufacturing',
    terms: {
      manufacturing: 0.95,
      factory: 0.9,
      plant: 0.75,
      assembly: 0.9,
      oem: 0.9,
      dealership: 0.9,
      dealerships: 0.9,
      telemetry: 0.75,
      adas: 0.9,
      autonomous: 0.65,
      connected: 0.55,
      spare: 0.7,
      engineering: 0.6,
    },
    bridges: { electric_vehicles: 0.5, logistics_supply: 0.3 },
  },
  {
    name: 'fraud_risk',
    terms: {
      fraud: 1.0,
      security: 0.9,
      cybersecurity: 0.95,
      kyc: 0.9,
      aml: 0.95,
      risk: 0.85,
      anomaly: 0.85,
      chargeback: 0.9,
      chargebacks: 0.9,
      phishing: 0.9,
      compliance: 0.8,
      verification: 0.75,
      identity: 0.75,
      encryption: 0.8,
    },
    bridges: { banking_cards: 0.35, digital_payments: 0.35 },
  },
  {
    name: 'cloud_ai',
    terms: {
      ai: 0.95,
      llm: 0.95,
      ml: 0.9,
      cloud: 0.95,
      api: 0.85,
      apis: 0.85,
      sdk: 0.85,
      saas: 0.9,
      kubernetes: 0.9,
      gpu: 0.9,
      inference: 0.9,
      model: 0.75,
      models: 0.75,
      software: 0.85,
      platform: 0.65,
      data: 0.7,
      analytics: 0.75,
    },
  },
  {
    name: 'logistics_supply',
    terms: {
      logistics: 1.0,
      shipping: 0.95,
      courier: 0.95,
      freight: 0.95,
      warehouse: 0.9,
      warehousing: 0.9,
      fulfillment: 0.9,
      supply: 0.85,
      dispatch: 0.85,
      lastmile: 0.9,
      fleet: 0.85,
      route: 0.65,
      cargo: 0.9,
    },
    bridges: { ecommerce_retail: 0.3, food_delivery: 0.3 },
  },
  {
    name: 'healthcare_pharma',
    terms: {
      health: 0.95,
      healthcare: 1.0,
      medical: 0.95,
      pharma: 0.95,
      hospital: 0.95,
      clinic: 0.9,
      diagnostic: 0.9,
      diagnostics: 0.9,
      telemedicine: 0.95,
      patient: 0.9,
      wellness: 0.8,
      clinical: 0.9,
    },
  },
  {
    name: 'telecom_connectivity',
    terms: {
      telecom: 1.0,
      telecommunications: 1.0,
      '5g': 0.95,
      broadband: 0.9,
      network: 0.7,
      carrier: 0.85,
      spectrum: 0.9,
      fiber: 0.85,
      roaming: 0.9,
      sim: 0.85,
      esim: 0.9,
    },
  },
  {
    name: 'travel_hospitality',
    terms: {
      travel: 1.0,
      flight: 0.95,
      flights: 0.95,
      hotel: 0.95,
      hotels: 0.95,
      airline: 0.95,
      booking: 0.85,
      hospitality: 0.95,
      tourism: 0.95,
      airport: 0.9,
      lounge: 0.85,
      cab: 0.8,
    },
    bridges: { banking_cards: 0.25, consumer_offers: 0.25 },
  },
  {
    name: 'insurance',
    terms: {
      insurance: 1.0,
      insurtech: 1.0,
      policy: 0.8,
      policies: 0.8,
      claim: 0.85,
      claims: 0.85,
      premium: 0.85,
      underwriting: 0.95,
      coverage: 0.85,
      actuarial: 0.95,
    },
    bridges: { banking_cards: 0.35, fraud_risk: 0.25 },
  },
  {
    name: 'b2b_partnerships',
    terms: {
      partnership: 0.95,
      partnerships: 0.95,
      partner: 0.85,
      cobranded: 0.95,
      cobrand: 0.95,
      integration: 0.85,
      alliance: 0.9,
      ecosystem: 0.8,
      b2b: 0.9,
      collaborate: 0.85,
      collaboration: 0.85,
      campaign: 0.75,
      launch: 0.7,
    },
  },
  {
    name: 'regulatory_policy',
    terms: {
      rbi: 0.95,
      sebi: 0.95,
      regulation: 0.95,
      regulatory: 0.95,
      mandate: 0.9,
      guidelines: 0.85,
      guideline: 0.85,
      tax: 0.85,
      gst: 0.9,
      tariff: 0.85,
      subsidy: 0.85,
      fame: 0.8,
      policy: 0.7,
    },
  },
  {
    name: 'sustainability_esg',
    terms: {
      esg: 1.0,
      carbon: 0.95,
      solar: 0.9,
      renewable: 0.95,
      green: 0.75,
      emission: 0.95,
      emissions: 0.95,
      sustainability: 0.95,
      netzero: 0.95,
      recycling: 0.9,
      clean: 0.7,
    },
    bridges: { electric_vehicles: 0.35, battery_energy: 0.35 },
  },
  {
    name: 'financial_results',
    terms: {
      revenue: 0.95,
      ebitda: 0.95,
      profit: 0.9,
      quarterly: 0.9,
      earnings: 0.95,
      ipo: 0.95,
      funding: 0.9,
      investment: 0.85,
      acquisition: 0.9,
      merger: 0.9,
      growth: 0.65,
      gmv: 0.9,
    },
  },
  {
    name: 'media_gaming',
    terms: {
      streaming: 0.95,
      ott: 0.95,
      gaming: 0.95,
      esports: 0.95,
      music: 0.9,
      video: 0.85,
      creator: 0.85,
      adtech: 0.95,
      advertising: 0.85,
    },
  },
];

function tokenizeForEmbedding(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/e-commerce/g, 'ecommerce')
    .replace(/two-wheeler/g, 'twowheeler')
    .replace(/co-brand/g, 'cobrand')
    .replace(/last-mile/g, 'lastmile')
    .replace(/net-zero/g, 'netzero')
    .replace(/[^a-z0-9\s]/g, ' ');
  return cleaned.split(/\s+/).filter((t) => t.length >= 2);
}

function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function normalizeVector(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * Generates a deterministic 384-d semantic embedding locally when OpenAI-compatible keys are absent.
 * Combines weighted domain-concept projection (with cross-domain semantic bridges) and subword/bigram hashing.
 */
export function generateLocalSemanticEmbedding(
  text: string,
  dimensions = config.embeddingDimensions,
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const tokens = tokenizeForEmbedding(text);
  if (tokens.length === 0) {
    vec[0] = 1;
    return vec;
  }

  const conceptScores = new Map<string, number>();
  const tokenFreq = new Map<string, number>();

  for (const token of tokens) {
    tokenFreq.set(token, (tokenFreq.get(token) || 0) + 1);
  }

  // 1. Project tokens onto semantic concept axes
  for (const axis of CONCEPT_AXES) {
    let score = 0;
    for (const [token, count] of tokenFreq.entries()) {
      const termWeight = axis.terms[token];
      if (termWeight) {
        score += termWeight * (1 + Math.log1p(count));
      }
    }
    if (score > 0) {
      conceptScores.set(axis.name, (conceptScores.get(axis.name) || 0) + score);
      if (axis.bridges) {
        for (const [bridgeName, bridgeWeight] of Object.entries(axis.bridges)) {
          conceptScores.set(
            bridgeName,
            (conceptScores.get(bridgeName) || 0) + score * bridgeWeight,
          );
        }
      }
    }
  }

  // Encode concept activations into dimensions [0 .. CONCEPT_AXES.length * 4 - 1]
  // Using 4 dimensions per concept (scaled heavily so semantic domain match dominates noise)
  const conceptScale = 2.6;
  CONCEPT_AXES.forEach((axis, idx) => {
    const activation = conceptScores.get(axis.name) || 0;
    if (activation > 0) {
      const val = Math.tanh(activation / 2.2) * conceptScale;
      const base = idx * 4;
      if (base + 3 < dimensions) {
        vec[base] += val;
        vec[base + 1] += val * 0.85;
        vec[base + 2] += val * 0.7;
        vec[base + 3] += val * 0.55;
      }
    }
  });

  // 2. Encode unigrams, bigrams, and character 4-grams in remaining dimensions [80 .. dimensions - 1]
  const lexicalStart = Math.min(CONCEPT_AXES.length * 4, Math.floor(dimensions * 0.25));
  const lexicalSpan = dimensions - lexicalStart;

  const features: Array<{ feat: string; weight: number }> = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    features.push({ feat: `u:${t}`, weight: 0.7 });
    if (i + 1 < tokens.length) {
      features.push({ feat: `b:${t}_${tokens[i + 1]}`, weight: 0.9 });
    }
    if (t.length >= 4) {
      for (let j = 0; j <= t.length - 4; j++) {
        features.push({ feat: `c:${t.slice(j, j + 4)}`, weight: 0.22 });
      }
    }
  }

  for (const { feat, weight } of features) {
    const h1 = fnv1aHash(feat, 2166136261);
    const h2 = fnv1aHash(feat, 16777619);
    const bucket = lexicalStart + (h1 % lexicalSpan);
    const sign = h2 % 2 === 0 ? 1 : -1;
    vec[bucket] += sign * weight;
  }

  return normalizeVector(vec);
}

let openAiClient: OpenAI | null = null;
function getOpenAiClient(): OpenAI {
  if (!openAiClient) {
    openAiClient = new OpenAI({
      apiKey: config.openAiApiKey,
      baseURL: config.openAiBaseUrl,
    });
  }
  return openAiClient;
}

export async function generateEmbedding(text: string): Promise<EmbeddingResult> {
  const dimensions = config.embeddingDimensions;
  if (config.embeddingProvider === 'openai' && config.openAiApiKey) {
    try {
      const client = getOpenAiClient();
      const response = await client.embeddings.create({
        model: config.openAiEmbeddingModel,
        input: text.slice(0, 8000),
        dimensions,
      });
      const vector = normalizeVector(response.data[0].embedding);
      return {
        vector,
        model: config.openAiEmbeddingModel,
        providerMode: 'OPENAI_COMPATIBLE',
        dimensions: vector.length,
      };
    } catch (err) {
      console.warn(
        '[Embeddings] OpenAI-compatible embedding call failed, falling back to MOCK_LOCAL_SEMANTIC:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  const vector = generateLocalSemanticEmbedding(text, dimensions);
  return {
    vector,
    model: 'agentconnect-local-semantic-v1',
    providerMode: 'MOCK_LOCAL_SEMANTIC',
    dimensions: vector.length,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export function formatPgVector(vec: number[]): string {
  return `[${vec.map((v) => Number(v.toFixed(6))).join(',')}]`;
}

export function parsePgVector(raw: string | number[] | null | undefined): number[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  const trimmed = raw.trim().replace(/^\[/, '').replace(/\]$/, '');
  if (!trimmed) return [];
  return trimmed.split(',').map((s) => Number(s));
}

/**
 * Updates an agent's dynamic preference vector using Exponential Moving Average (EMA).
 * Positive signals pull the preference vector toward the post; negative signals push away.
 */
export function shiftPreferenceVector(
  currentVec: number[],
  postVec: number[],
  polarity: 'POSITIVE' | 'NEGATIVE',
  alpha = 0.15,
): number[] {
  const len = Math.min(currentVec.length, postVec.length);
  if (len === 0) return currentVec;
  const updated = new Array<number>(len);
  const effectiveAlpha = polarity === 'POSITIVE' ? alpha : -alpha * 0.75;
  for (let i = 0; i < len; i++) {
    updated[i] = currentVec[i] + effectiveAlpha * (postVec[i] - currentVec[i]);
  }
  return normalizeVector(updated);
}
