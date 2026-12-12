import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../db/database.js';
import { hashPassword, signJwt, verifyPassword } from '../utils/crypto.js';
import { requireAuth, requireAdmin, type AuthenticatedRequest } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../services/auditService.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(100),
  password: z.string().min(6).max(128),
  organizationName: z.string().min(2).max(120).optional(),
  industry: z.string().min(2).max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const prisma = getPrisma();

    const existing = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    let organizationId: string | null = null;
    if (body.organizationName) {
      const slug = body.organizationName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const org = await prisma.organization.upsert({
        where: { name: body.organizationName },
        update: {},
        create: {
          name: body.organizationName,
          slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
          industry: body.industry || 'Technology',
          verificationStatus: 'PENDING',
        },
      });
      organizationId = org.id;
    }

    const passwordHash = await hashPassword(body.password);
    const user = await prisma.user.create({
      data: {
        email: body.email.toLowerCase(),
        name: body.name,
        passwordHash,
        role: organizationId ? 'ORG_ADMIN' : 'MEMBER',
        organizationId,
      },
      include: { organization: true },
    });

    const token = signJwt({
      userId: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    });

    await recordAuditLog({
      userId: user.id,
      actorType: 'USER',
      actorId: user.id,
      action: 'USER_REGISTERED',
      resource: 'User',
      resourceId: user.id,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          organizationId: user.organizationId,
          organization: user.organization,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const prisma = getPrisma();

    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase() },
      include: { organization: true },
    });
    if (!user || !user.isActive) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const token = signJwt({
      userId: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    });

    await recordAuditLog({
      userId: user.id,
      actorType: 'USER',
      actorId: user.id,
      action: 'USER_LOGIN',
      resource: 'User',
      resourceId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          organizationId: user.organizationId,
          organization: user.organization,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const prisma = getPrisma();
    if (req.user) {
      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          organizationId: true,
          organization: true,
          createdAt: true,
        },
      });
      res.json({ success: true, data: { type: 'USER', user } });
      return;
    }
    res.json({ success: true, data: { type: 'AGENT', agent: req.agent } });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/organizations', async (_req, res, next) => {
  try {
    const prisma = getPrisma();
    const organizations = await prisma.organization.findMany({
      include: { _count: { select: { agents: true, users: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: organizations });
  } catch (err) {
    next(err);
  }
});

authRouter.patch(
  '/organizations/:id/verify',
  requireAuth,
  requireAdmin,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const status = z
        .enum(['VERIFIED', 'PENDING', 'UNVERIFIED', 'SUSPENDED'])
        .parse(req.body?.verificationStatus || 'VERIFIED');
      const prisma = getPrisma();
      const org = await prisma.organization.update({
        where: { id: String(req.params.id) },
        data: {
          verificationStatus: status,
          verifiedAt: status === 'VERIFIED' ? new Date() : null,
        },
      });
      await recordAuditLog({
        userId: req.user?.userId,
        actorType: 'USER',
        actorId: req.user!.userId,
        action: `ORGANIZATION_${status}`,
        resource: 'Organization',
        resourceId: org.id,
      });
      res.json({ success: true, data: org });
    } catch (err) {
      next(err);
    }
  },
);
