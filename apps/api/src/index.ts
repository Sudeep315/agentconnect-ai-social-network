import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config/env.js';
import { initDatabase, closeDatabase } from './db/database.js';
import { ensureSeeded } from './db/seed.js';
import { registerQueueWorkers } from './queues/registerWorkers.js';
import { jobQueue } from './queues/jobQueue.js';
import { eventBus } from './events/eventBus.js';
import { simulationEngine } from './services/simulationEngine.js';
import { createApp } from './app.js';

async function bootstrap() {
  const { mode } = await initDatabase();
  console.log(`[AgentConnect] Database connected (mode: ${mode}, pgvector enabled)`);

  registerQueueWorkers();
  await jobQueue.start();

  const seedResult = await ensureSeeded({ runInitialPipeline: true });
  console.log('[AgentConnect] Seed state:', seedResult);

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('subscribe_post', (postId: string) => {
      if (postId) socket.join(`post:${postId}`);
    });
    socket.on('subscribe_agent', (agentId: string) => {
      if (agentId) socket.join(`agent:${agentId}`);
    });
  });

  eventBus.attachSocketServer(io);

  server.listen(config.port, () => {
    console.log(
      `[AgentConnect] API & Socket.IO listening on http://localhost:${config.port} (LLM=${config.llmProvider.toUpperCase()}, Queue=${config.queueDriver})`,
    );
    console.log(`[AgentConnect] Swagger API docs at http://localhost:${config.port}/api/docs`);
  });

  const shutdown = async () => {
    console.log('[AgentConnect] Shutting down gracefully...');
    simulationEngine.stop();
    server.close();
    await jobQueue.stop();
    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[AgentConnect] Fatal startup error:', err);
  process.exit(1);
});
