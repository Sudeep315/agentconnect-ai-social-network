import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import pg from 'pg';
import { config } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let pgliteInstance: PGlite | null = null;
let socketServer: PGLiteSocketServer | null = null;
let prismaInstance: PrismaClient | null = null;
let pgPoolInstance: pg.Pool | null = null;
let initializedMode: 'pglite' | 'postgres' | null = null;

function resolveMigrationPath(rel: string): string {
  const fromSrc = path.resolve(__dirname, '../../prisma/migrations', rel);
  if (fs.existsSync(fromSrc)) return fromSrc;
  return path.resolve(process.cwd(), 'prisma/migrations', rel);
}

function readSqlClean(filePath: string): string {
  const raw = fs.readFileSync(filePath, 'utf8');
  return raw.replace(/^\uFEFF/, '');
}

async function applySchemaToPg(
  execSql: (sql: string) => Promise<unknown>,
  queryTableExists: () => Promise<boolean>,
): Promise<void> {
  await execSql('CREATE EXTENSION IF NOT EXISTS vector;');
  const exists = await queryTableExists();
  if (!exists) {
    const initSql = readSqlClean(resolveMigrationPath('0001_init/migration.sql'));
    await execSql(initSql);
  }
  const hnswSql = readSqlClean(resolveMigrationPath('0002_pgvector_hnsw/migration.sql'));
  await execSql(hnswSql);
}

export async function initDatabase(overrideUrl?: string): Promise<{
  prisma: PrismaClient;
  mode: 'pglite' | 'postgres';
  connectionString: string;
}> {
  if (prismaInstance && initializedMode) {
    return {
      prisma: prismaInstance,
      mode: initializedMode,
      connectionString: process.env.DATABASE_URL || config.databaseUrl,
    };
  }

  const targetUrl = overrideUrl || process.env.DATABASE_URL || config.databaseUrl;

  if (targetUrl.startsWith('pglite://')) {
    const loc = targetUrl.replace('pglite://', '');
    let dataDir: string | undefined;
    if (loc !== 'memory' && loc !== ':memory:') {
      dataDir = path.isAbsolute(loc) ? loc : path.resolve(process.cwd(), loc);
      fs.mkdirSync(dataDir, { recursive: true });
      // Remove stale postmaster.pid if previous dev process was forcefully terminated
      const pidFile = path.join(dataDir, 'postmaster.pid');
      if (fs.existsSync(pidFile)) {
        try {
          fs.unlinkSync(pidFile);
        } catch {
          // ignore if locked by an active instance
        }
      }
    }

    try {
      pgliteInstance = await PGlite.create({
        dataDir,
        extensions: { vector },
      });
    } catch (err) {
      if (dataDir) {
        console.warn('[DB] Recovering from unclean PGlite shutdown, reinitializing local store...');
        fs.rmSync(dataDir, { recursive: true, force: true });
        fs.mkdirSync(dataDir, { recursive: true });
        pgliteInstance = await PGlite.create({
          dataDir,
          extensions: { vector },
        });
      } else {
        throw err;
      }
    }

    await applySchemaToPg(
      async (sql) => pgliteInstance!.exec(sql),
      async () => {
        const res = await pgliteInstance!.query<{ exists: boolean }>(
          `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'User') AS exists;`,
        );
        return Boolean(res.rows[0]?.exists);
      },
    );

    const requestedPort = targetUrl.includes('memory') ? 0 : config.pglitePort;
    socketServer = new PGLiteSocketServer({
      db: pgliteInstance,
      host: '127.0.0.1',
      port: requestedPort,
      maxConnections: 5,
    });
    await socketServer.start();
    const rawConn = socketServer.getServerConn();
    // Single serialized TCP connection prevents PGLite protocol prepared-statement cross-talk
    const pgUrl = `postgresql://postgres:postgres@${rawConn}/postgres?schema=public&connection_limit=1`;
    process.env.DATABASE_URL = pgUrl;

    prismaInstance = new PrismaClient({
      datasources: { db: { url: pgUrl } },
    });
    await prismaInstance.$connect();
    initializedMode = 'pglite';

    return {
      prisma: prismaInstance,
      mode: 'pglite',
      connectionString: pgUrl,
    };
  }

  // Standard PostgreSQL mode
  process.env.DATABASE_URL = targetUrl;
  pgPoolInstance = new pg.Pool({ connectionString: targetUrl, max: 20 });
  await applySchemaToPg(
    async (sql) => pgPoolInstance!.query(sql),
    async () => {
      const res = await pgPoolInstance!.query<{ exists: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'User') AS exists;`,
      );
      return Boolean(res.rows[0]?.exists);
    },
  );

  prismaInstance = new PrismaClient({
    datasources: { db: { url: targetUrl } },
  });
  await prismaInstance.$connect();
  initializedMode = 'postgres';

  return {
    prisma: prismaInstance,
    mode: 'postgres',
    connectionString: targetUrl,
  };
}

export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return prismaInstance;
}

export async function rawQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const prisma = getPrisma();
  return prisma.$queryRawUnsafe<T[]>(sql, ...params);
}

export async function rawExecute(sql: string, params: unknown[] = []): Promise<number> {
  const prisma = getPrisma();
  return prisma.$executeRawUnsafe(sql, ...params);
}

export function getDatabaseMode(): 'pglite' | 'postgres' | null {
  return initializedMode;
}

export async function closeDatabase(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
  if (pgPoolInstance) {
    await pgPoolInstance.end();
    pgPoolInstance = null;
  }
  if (socketServer) {
    await socketServer.stop();
    socketServer = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
  initializedMode = null;
}
