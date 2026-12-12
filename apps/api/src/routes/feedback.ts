import { Router } from 'express';
import { z } from 'zod';
import { getFeedbackAnalytics, recordFeedbackSignal } from '../services/feedbackService.js';
import { getPrisma } from '../db/database.js';

export const feedbackRouter = Router();

feedbackRouter.post('/', async (req, res, next) => {
  try {
    const body = z
      .object({
        postId: z.string().uuid(),
        agentId: z.string().uuid(),
        signalType: z.enum([
          'COMMENTED',
          'LIKED',
          'MARKED_RELEVANT',
          'MARKED_IRRELEVANT',
          'FOLLOWED_TOPIC',
          'BLOCKED_TOPIC',
          'UNSUBSCRIBED',
          'IGNORED',
        ]),
        notes: z.string().max(500).optional(),
      })
      .parse(req.body);

    const feedback = await recordFeedbackSignal(body);

    // If agent explicitly blocks a topic, persist blocked subscription too
    if (body.signalType === 'BLOCKED_TOPIC') {
      const prisma = getPrisma();
      const post = await prisma.post.findUnique({ where: { id: body.postId } });
      if (post?.topic) {
        await prisma.agentSubscription.upsert({
          where: { agentId_topic: { agentId: body.agentId, topic: post.topic } },
          update: { isBlocked: true },
          create: {
            agentId: body.agentId,
            topic: post.topic,
            industry: post.industry,
            isBlocked: true,
          },
        });
      }
    }

    res.status(201).json({ success: true, data: feedback });
  } catch (err) {
    next(err);
  }
});

feedbackRouter.get('/engagement', async (_req, res, next) => {
  try {
    const analytics = await getFeedbackAnalytics();
    res.json({ success: true, data: analytics });
  } catch (err) {
    next(err);
  }
});
