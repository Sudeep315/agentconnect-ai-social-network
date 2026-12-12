import { initDatabase, closeDatabase } from './database.js';

async function main() {
  console.log('[DB] Running AgentConnect database migrations & pgvector setup...');
  const { mode } = await initDatabase();
  console.log(`[DB] Migrations & HNSW vector indexes verified (mode: ${mode}).`);
  await closeDatabase();
}

main().catch((err) => {
  console.error('[DB] Migration failed:', err);
  process.exit(1);
});
