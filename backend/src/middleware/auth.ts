import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getJwtSecret } from '../utils/tokenUtils.js';

declare global {
  namespace Express {
    interface User {
      id?: string;
      name?: string;
      email?: string;
      role?: string;
      [key: string]: any;
    }
  }
}

export interface AuthRequest extends Request {
  user?: any;
}

export function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return req.cookies?.armbiz_at;
}

/**
 * Best-effort synchronous/JWT auth reader for public endpoints that show extra info
 * or access to an owning user/admin without failing anonymous requests.
 */
export function tryOptionalAuth(req: Request): { id?: string; name?: string; role?: string } | null {
  try {
    const token = extractToken(req);
    if (!token) return null;
    const decoded = jwt.verify(token, getJwtSecret()) as any;
    return decoded || null;
  } catch {
    return null;
  }
}

export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const token = extractToken(req);

    if (!token) {
      res.status(401).json({ success: false, message: 'No token provided' });
      return;
    }

    const decoded = jwt.verify(token, getJwtSecret()) as AuthRequest['user'];
    if (!decoded?.id) {
      res.status(401).json({ success: false, message: 'Invalid token payload' });
      return;
    }

    const userDoc = await User.findById(decoded.id).select(
      'role verified accountStatus autoUnfreezeAt staffAccessEnabled tokenVersion name email staffTitle'
    );
    if (!userDoc) {
      res.status(401).json({ success: false, message: 'User no longer exists' });
      return;
    }

    if (
      typeof (decoded as any).tokenVersion === 'number' &&
      (userDoc.tokenVersion || 0) !== (decoded as any).tokenVersion
    ) {
      res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        message: 'Your session was revoked by an administrator. Please login again.',
      });
      return;
    }

    if (userDoc.role === 'staff' && (userDoc as any).staffAccessEnabled === false) {
      res.status(403).json({
        success: false,
        code: 'STAFF_ACCESS_DISABLED',
        message: 'Ձեր աշխատակցային մուտքը արգելափակված է կամ կասեցված է հիմնական ադմինի կողմից։',
      });
      return;
    }

    if ((userDoc as any).accountStatus === 'frozen') {
      const autoUnfreezeAt = (userDoc as any).autoUnfreezeAt;
      if (autoUnfreezeAt && new Date(autoUnfreezeAt) <= new Date()) {
        (userDoc as any).accountStatus = 'active';
        (userDoc as any).frozenAt = undefined;
        (userDoc as any).autoUnfreezeAt = undefined;
        await userDoc.save();
      } else {
        res.status(403).json({
          success: false,
          code: 'ACCOUNT_FROZEN',
          message: 'Your account is temporarily frozen.',
          autoUnfreezeAt,
        });
        return;
      }
    }

    if ((userDoc as any).accountStatus === 'pending_deletion') {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_PENDING_DELETION',
        message: 'Your account is scheduled for deletion.',
      });
      return;
    }

    req.user = {
      ...decoded,
      id: String(userDoc._id),
      name: userDoc.name,
      email: userDoc.email,
      role: userDoc.role,
      verified: userDoc.verified,
      staffTitle: (userDoc as any).staffTitle,
      staffAccessEnabled: (userDoc as any).staffAccessEnabled !== false,
    };
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

export const requireVerified = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Not authenticated' });
    return;
  }

  if (typeof req.user.verified === 'boolean') {
    if (!req.user.verified) {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address to access this feature.',
      });
      return;
    }
    next();
    return;
  }

  try {
    const userDoc = await User.findById(req.user.id);
    if (!userDoc || !userDoc.verified) {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address to access this feature.',
      });
      return;
    }
    req.user.verified = userDoc.verified;
    next();
  } catch {
    res.status(403).json({
      success: false,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Verification check failed',
    });
  }
};

export const authorize = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Not authenticated' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({ message: 'Not authorized' });
      return;
    }

    next();
  };
};
