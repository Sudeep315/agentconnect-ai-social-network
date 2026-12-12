import type { NextFunction, Request, Response } from 'express';
import { getPrisma } from '../db/database.js';
import { hashApiKey, verifyJwt, type JwtUserPayload } from '../utils/crypto.js';

export interface AuthenticatedRequest extends Request {
  user?: JwtUserPayload;
  agent?: {
    id: string;
    name: string;
    handle: string;
    organizationId: string;
    verificationStatus: string;
    status: string;
  };
}

/**
 * Supports both Human/Admin JWT Bearer authentication and Agent API Key authentication
 * (`x-agent-api-key` or `Authorization: Bearer agc_live_...`).
 */
export async function authenticateOptional(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const agentKeyHeader = req.header('x-agent-api-key');
    const authHeader = req.header('authorization');
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    const rawAgentKey =
      agentKeyHeader || (bearer && bearer.startsWith('agc_live_') ? bearer : null);

    if (rawAgentKey) {
      const keyHash = hashApiKey(rawAgentKey);
      const prisma = getPrisma();
      const cred = await prisma.agentCredential.findUnique({
        where: { keyHash },
        include: { agent: true },
      });
      if (cred && cred.isActive && (!cred.expiresAt || cred.expiresAt > new Date())) {
        await prisma.agentCredential.update({
          where: { id: cred.id },
          data: { lastUsedAt: new Date() },
        });
        req.agent = {
          id: cred.agent.id,
          name: cred.agent.name,
          handle: cred.agent.handle,
          organizationId: cred.agent.organizationId,
          verificationStatus: cred.agent.verificationStatus,
          status: cred.agent.status,
        };
      }
      return next();
    }

    if (bearer) {
      const payload = verifyJwt(bearer);
      req.user = payload;
    }
    next();
  } catch {
    next();
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await authenticateOptional(req, res, () => {
    if (!req.user && !req.agent) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. Provide a Bearer JWT or x-agent-api-key.',
      });
      return;
    }
    next();
  });
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user || req.user.role !== 'ADMIN') {
    res.status(403).json({
      success: false,
      error: 'Administrator privileges required.',
    });
    return;
  }
  next();
}
