import jwt from 'jsonwebtoken';

const DEV_FALLBACK_JWT_SECRET = 'armbiz_dev_secret_key_2026';

/**
 * Returns the single authoritative JWT signing/verification secret.
 * Throws in production if JWT_SECRET is not configured.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable must be configured in production.');
  }
  return DEV_FALLBACK_JWT_SECRET;
}

export const generateToken = (id: string, email: string, role: string): string => {
  return jwt.sign(
    { id, email, role },
    getJwtSecret(),
    { expiresIn: (process.env.JWT_EXPIRE as any) || '7d' }
  );
};

export const verifyToken = (token: string): any => {
  try {
    return jwt.verify(token, getJwtSecret());
  } catch (error) {
    throw new Error('Invalid token');
  }
};

export const decodeToken = (token: string): any => {
  return jwt.decode(token);
};

export const signPhoneVerificationToken = (phone: string, purpose = 'business_register'): string => {
  return jwt.sign(
    { scope: 'phone_verified', phone, purpose },
    getJwtSecret(),
    { expiresIn: '30m' }
  );
};

export const verifyPhoneVerificationToken = (token: string, expectedPhone: string): boolean => {
  if (!token || !expectedPhone) return false;
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as { scope?: string; phone?: string };
    return decoded?.scope === 'phone_verified' && decoded?.phone === expectedPhone;
  } catch {
    return false;
  }
};
