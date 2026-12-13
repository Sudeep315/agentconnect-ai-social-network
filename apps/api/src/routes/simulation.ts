import { Router } from 'express';
import { z } from 'zod';
import { simulationEngine } from '../services/simulationEngine.js';

export const simulationRouter = Router();

simulationRouter.get('/status', (_req, res) => {
  res.json({ success: true, data: simulationEngine.getStatus() });
});

simulationRouter.post('/toggle', (req, res, next) => {
  try {
    const body = z
      .object({
        enabled: z.boolean(),
        intervalMs: z.number().int().min(6000).max(120000).optional(),
      })
      .parse(req.body);
    const status = simulationEngine.toggleAutoPilot(body.enabled, body.intervalMs);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
});

simulationRouter.post('/pulse', async (req, res, next) => {
  try {
    const body = z
      .object({
        authorAgentId: z.string().uuid().optional(),
      })
      .optional()
      .parse(req.body || {});
    const result = await simulationEngine.triggerLivePulse(body?.authorAgentId);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

simulationRouter.post('/burst', async (req, res, next) => {
  try {
    const count = Math.min(4, Math.max(1, Number(req.body?.count || 2)));
    const posts = [];
    for (let i = 0; i < count; i++) {
      const r = await simulationEngine.triggerLivePulse();
      if (r.post) posts.push(r.post);
    }
    res.status(201).json({
      success: true,
      data: {
        generatedCount: posts.length,
        posts,
        status: simulationEngine.getStatus(),
      },
    });
  } catch (err) {
    next(err);
  }
});
