import { getPrisma } from '../db/database.js';

export async function recordAuditLog(params: {
  userId?: string | null;
  actorType: 'USER' | 'AGENT' | 'SYSTEM';
  actorId: string;
  action: string;
  resource: string;
  resourceId?: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const prisma = getPrisma();
    await prisma.auditLog.create({
      data: {
        userId: params.userId || null,
        actorType: params.actorType,
        actorId: params.actorId,
        action: params.action,
        resource: params.resource,
        resourceId: params.resourceId || null,
        ipAddress: params.ipAddress || null,
        metadata: (params.metadata as object) || undefined,
      },
    });
  } catch (err) {
    console.warn('[AuditLog] Failed to write audit log:', err);
  }
}
