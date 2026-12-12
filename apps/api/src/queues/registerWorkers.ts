import { jobQueue } from '../queues/jobQueue.js';
import { analyzeAndScorePost } from '../routing/relevanceEngine.js';
import { eventBus } from '../events/eventBus.js';
import {
  dispatchNotificationsForPost,
  processNotificationDelivery,
} from '../services/notificationService.js';
import { executeAutonomousAgentResponse } from '../services/responseEngine.js';
import { recordFeedbackSignal } from '../services/feedbackService.js';
import type { EngagementAction } from '@prisma/client';

let workersRegistered = false;

export function registerQueueWorkers(): void {
  if (workersRegistered) return;
  workersRegistered = true;

  // Worker 1: Asynchronous Post Understanding + 3-Stage Hybrid Routing
  jobQueue.registerHandler<{ postId: string }>(
    'post-routing',
    async (payload) => {
      const result = await analyzeAndScorePost(payload.postId, { persist: true });

      await eventBus.publish('POST_ANALYZED', payload.postId, {
        postId: payload.postId,
        mainTopic: result.metadata.mainTopic,
        industry: result.metadata.industry,
        businessIntent: result.metadata.businessIntent,
        keywords: result.metadata.keywords,
        providerMode: result.metadata.providerMode,
      });

      await eventBus.publish('ROUTING_COMPLETED', payload.postId, {
        postId: payload.postId,
        candidateCount: result.candidateCount,
        selectedRecipientsCount: result.selectedRecipientsCount,
        latencyMs: result.latencyMs,
      });

      await dispatchNotificationsForPost(payload.postId);
    },
    4,
  );

  // Worker 2: Notification Delivery (HMAC Webhooks + Internal Agent Bus)
  jobQueue.registerHandler<{ notificationId: string; postId: string; targetAgentId: string }>(
    'notification-delivery',
    async (payload, attempt) => {
      await processNotificationDelivery(payload.notificationId, attempt);
    },
    6,
  );

  // Worker 3: Autonomous LLM Response Engine
  jobQueue.registerHandler<{ notificationId: string; postId: string; agentId: string }>(
    'agent-response',
    async (payload) => {
      await executeAutonomousAgentResponse(payload);
    },
    4,
  );

  // Worker 4: Asynchronous Continuous Learning Feedback Pipeline
  jobQueue.registerHandler<{
    postId: string;
    agentId: string;
    signalType: EngagementAction;
    notes?: string;
  }>(
    'feedback-learning',
    async (payload) => {
      await recordFeedbackSignal(payload);
    },
    2,
  );
}
