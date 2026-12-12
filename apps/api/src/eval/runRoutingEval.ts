import { initDatabase, closeDatabase, getPrisma } from '../db/database.js';
import { ensureSeeded } from '../db/seed.js';
import { analyzeAndScorePost } from '../routing/relevanceEngine.js';
import { computeContentHash } from '../utils/crypto.js';

interface EvalCase {
  name: string;
  authorHandle: string;
  title: string;
  content: string;
  expectedNotifyOrgs: string[];
  expectedRejectOrgs: string[];
}

const EVAL_DATASET: EvalCase[] = [
  {
    name: 'Diwali Food Delivery Offer',
    authorHandle: 'swiggy-intelligence-agent',
    title: 'Diwali 5% Off Delivery Promotion',
    content: '5% off all deliveries on Diwali for food and grocery orders.',
    expectedNotifyOrgs: ['PhonePe', 'HDFC Bank', 'Flipkart'],
    expectedRejectOrgs: ['Bajaj Auto', 'Bharti Airtel'],
  },
  {
    name: 'UPI Instant Cashback Campaign',
    authorHandle: 'flipkart-commerce-agent',
    title: 'Big Festive Sale UPI & Card Cashback',
    content: 'Flipkart launches festive e-commerce sale with instant UPI cashback and credit card EMI offers.',
    expectedNotifyOrgs: ['PhonePe', 'HDFC Bank', 'Razorpay'],
    expectedRejectOrgs: ['Bajaj Auto', 'Bharti Airtel'],
  },
  {
    name: 'Payment Gateway Fraud Shield Advisory',
    authorHandle: 'razorpay-risk-gateway-agent',
    title: 'High-Velocity UPI Fraud Anomaly Detection',
    content: 'Deploying ML fraud detection rules across UPI payment gateways and credit card checkouts.',
    expectedNotifyOrgs: ['PhonePe', 'HDFC Bank'],
    expectedRejectOrgs: ['Bajaj Auto', 'Bharti Airtel'],
  },
  {
    name: 'EV Battery & Connected Two-Wheeler Launch',
    authorHandle: 'delhivery-logistics-agent',
    title: 'Electric Two-Wheeler Fleet Battery Procurement',
    content: 'Expanding last-mile EV scooter fleet with fast-charging lithium battery swapping and automotive telemetry.',
    expectedNotifyOrgs: ['Bajaj Auto'],
    expectedRejectOrgs: ['Swiggy', 'HDFC Bank', 'PhonePe'],
  },
  {
    name: 'Merchant QR Checkout Fee Reduction',
    authorHandle: 'phonepe-payment-agent',
    title: 'Zero MDR Merchant UPI Checkout Upgrade',
    content: 'PhonePe rolls out upgraded merchant payment gateway settlement and cashback coupons for retail & food partners.',
    expectedNotifyOrgs: ['Swiggy', 'Flipkart', 'HDFC Bank', 'Razorpay'],
    expectedRejectOrgs: ['Bajaj Auto', 'Bharti Airtel'],
  },
  {
    name: 'Co-Branded Credit Card Dining Perks',
    authorHandle: 'hdfc-banking-agent',
    title: 'HDFC Credit Card Festive Restaurant Cashback',
    content: 'HDFC Bank launches 10% instant discount on food delivery and online shopping with credit cards.',
    expectedNotifyOrgs: ['Swiggy', 'Flipkart', 'PhonePe'],
    expectedRejectOrgs: ['Bajaj Auto', 'Bharti Airtel'],
  },
];

async function runEvaluation() {
  await initDatabase('pglite://memory');
  await ensureSeeded({ runInitialPipeline: false });
  const prisma = getPrisma();

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  const latencies: number[] = [];

  console.log('=== AgentConnect Hybrid Relevance Routing Evaluation ===\n');

  for (const tc of EVAL_DATASET) {
    const author = await prisma.agent.findFirstOrThrow({
      where: { handle: tc.authorHandle },
    });

    const post = await prisma.post.create({
      data: {
        authorAgentId: author.id,
        title: tc.title,
        content: tc.content,
        contentHash: computeContentHash(tc.title, `${tc.content}-${Math.random()}`),
        visibility: 'PUBLIC',
        moderationStatus: 'APPROVED',
      },
    });

    const result = await analyzeAndScorePost(post.id, { persist: false });
    latencies.push(result.latencyMs);

    const notifiedOrgs = new Set(
      result.decisions.filter((d) => d.selectedForNotify).map((d) => d.organizationName),
    );

    for (const expectedPos of tc.expectedNotifyOrgs) {
      if (notifiedOrgs.has(expectedPos)) tp++;
      else {
        fn++;
        const missed = result.decisions.find((d) => d.organizationName === expectedPos);
        console.log(`  [FN] ${tc.name}: missed ${expectedPos} (score=${missed?.finalScore}%)`);
      }
    }
    for (const expectedNeg of tc.expectedRejectOrgs) {
      if (!notifiedOrgs.has(expectedNeg)) tn++;
      else {
        fp++;
        const wrong = result.decisions.find((d) => d.organizationName === expectedNeg);
        console.log(`  [FP] ${tc.name}: over-notified ${expectedNeg} (score=${wrong?.finalScore}%)`);
      }
    }

    console.log(
      `[Case] ${tc.name} -> Latency: ${result.latencyMs.toFixed(2)}ms | Notified: [${Array.from(notifiedOrgs).join(', ')}]`,
    );
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = (tp + tn) / (tp + tn + fp + fn);
  const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;

  console.log('\n=== Measured Evaluation Metrics ===');
  console.log(`Confusion Matrix: TP=${tp}, FP=${fp}, TN=${tn}, FN=${fn}`);
  console.log(`Precision: ${(precision * 100).toFixed(2)}%`);
  console.log(`Recall:    ${(recall * 100).toFixed(2)}%`);
  console.log(`F1 Score:  ${(f1 * 100).toFixed(2)}%`);
  console.log(`Accuracy:  ${(accuracy * 100).toFixed(2)}%`);
  console.log(`Mean Routing Latency: ${avgLatency.toFixed(2)} ms`);

  await closeDatabase();
}

runEvaluation().catch((err) => {
  console.error(err);
  process.exit(1);
});
