import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User, { IUser } from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import PhoneOtp from '../models/PhoneOtp.js';
import Business from '../models/Business.js';
import AuditLog from '../models/AuditLog.js';
import DeletedAccountTombstone from '../models/DeletedAccountTombstone.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { tryOptionalAuth } from '../middleware/auth.js';
import { sendEmail } from '../utils/sendEmail.js';
import { sendOtpSms } from '../utils/smsService.js';
import { getVerifyEmailTemplate, getResetPasswordTemplate } from '../utils/emailTemplates/index.js';
import {
  getJwtSecret,
  signPhoneVerificationToken,
  verifyPhoneVerificationToken,
} from '../utils/tokenUtils.js';
import { normalizePhoneE164, validateEmail, validatePhone } from '../utils/validators.js';

function isPersistentConsoleRole(role?: string): boolean {
  return role === 'admin' || role === 'staff';
}

// ─── Helper: Cookie Options ──────────────────────────────────────────────────
function getCookieOptions(isRefreshToken = false, isPersistentConsole = false) {
  const isProduction = process.env.NODE_ENV === 'production';
  const sameSiteSetting = (process.env.COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') || (isProduction ? 'none' : 'lax');
  const refreshPath = process.env.COOKIE_REFRESH_PATH || '/';
  const persistentMs = 365 * 24 * 60 * 60 * 1000;
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: sameSiteSetting,
    path: isRefreshToken ? refreshPath : '/',
    ...(isPersistentConsole
      ? { maxAge: persistentMs }
      : isRefreshToken
        ? { maxAge: 7 * 24 * 60 * 60 * 1000 }
        : { maxAge: 15 * 60 * 1000 }),
  };
}

function validatePasswordPolicy(password: string): { valid: boolean; message?: string } {
  if (!password || password.length < 8) {
    return { valid: false, message: 'Գաղտնաբառը պետք է լինի առնվազն 8 նիշ: / Password must be at least 8 characters long' };
  }
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password);
  if (!hasUpper || !hasNumber || !hasSymbol) {
    return {
      valid: false,
      message: 'Գաղտնաբառը պետք է պարունակի առնվազն 1 մեծատառ, 1 թիվ և 1 սիմվոլ (!@#$%^&*): / Password must contain at least 1 uppercase letter, 1 number, and 1 special symbol.',
    };
  }
  return { valid: true };
}

function signAccessToken(user: IUser) {
  const expiresIn = isPersistentConsoleRole(user.role) ? '3650d' : '15m';
  return jwt.sign(
    {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      verified: user.verified,
      tokenVersion: user.tokenVersion || 0,
      staffTitle: user.staffTitle,
    },
    getJwtSecret(),
    { expiresIn }
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function createAndSetTokens(res: Response, user: IUser, req?: Request) {
  const persistent = isPersistentConsoleRole(user.role);
  const accessToken = signAccessToken(user);
  const refreshTokenRaw = crypto.randomBytes(40).toString('hex');
  const tokenHash = sha256Hex(refreshTokenRaw);

  const expiresAt = new Date(Date.now() + (persistent ? 365 : 7) * 24 * 60 * 60 * 1000);
  const userAgent = req?.headers['user-agent'] ? String(req.headers['user-agent']).slice(0, 220) : undefined;
  const ipAddress = req?.ip ? String(req.ip).slice(0, 64) : undefined;

  await RefreshToken.create({
    user: user._id,
    tokenHash,
    userAgent,
    ipAddress,
    lastUsedAt: new Date(),
    expiresAt,
  });

  res.cookie('treeo_at', accessToken, getCookieOptions(false, persistent));
  res.cookie('treeo_rt', refreshTokenRaw, getCookieOptions(true, persistent));

  return accessToken;
}

export function clearAuthCookies(res: Response) {
  const isProduction = process.env.NODE_ENV === 'production';
  const sameSiteSetting = (process.env.COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') || (isProduction ? 'none' : 'lax');
  const refreshPath = process.env.COOKIE_REFRESH_PATH || '/';

  res.clearCookie('treeo_at', {
    httpOnly: true,
    secure: isProduction,
    sameSite: sameSiteSetting,
    path: '/',
  });
  res.clearCookie('treeo_rt', {
    httpOnly: true,
    secure: isProduction,
    sameSite: sameSiteSetting,
    path: refreshPath,
  });
}

export function userPayload(user: IUser) {
  return {
    id: user._id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    staffTitle: user.staffTitle,
    staffAccessEnabled: user.staffAccessEnabled !== false,
    lastLoginAt: user.lastLoginAt,
    accountType: user.accountType,
    avatar: user.avatar,
    phone: user.phone,
    phoneCountry: user.phoneCountry,
    phoneVerified: Boolean(user.phoneVerified),
    treeoCoins: user.treeoCoins || 0,
    verified: user.verified,
    accountStatus: user.accountStatus || 'active',
    frozenAt: user.frozenAt,
    autoUnfreezeAt: user.autoUnfreezeAt,
    deletedAt: user.deletedAt,
    scheduledPurgeAt: user.scheduledPurgeAt,
    oauthProviders: user.oauthProviders || [],
  };
}

// ─── Register ─────────────────────────────────────────────────────────────────
export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { name, username, email, password, phone, phoneCountry, phoneVerificationToken, contactEmail, accountType, inviteCode } = req.body;

  if (!name || !email || !password) {
    res.status(400).json({ success: false, message: 'Please provide name, email, and password' });
    return;
  }

  if (!validateEmail(String(email))) {
    res.status(400).json({ success: false, message: 'Please provide a valid email address' });
    return;
  }

  let normalizedPhone: string | undefined;
  let isPhoneVerified = false;
  if (phone && String(phone).trim()) {
    if (!validatePhone(String(phone))) {
      res.status(400).json({ success: false, message: 'Please provide a valid international phone number' });
      return;
    }
    normalizedPhone = normalizePhoneE164(String(phone));
    if (phoneVerificationToken && verifyPhoneVerificationToken(String(phoneVerificationToken), normalizedPhone)) {
      isPhoneVerified = true;
    }
  }

  const passCheck = validatePasswordPolicy(password);
  if (!passCheck.valid) {
    res.status(400).json({ success: false, message: passCheck.message });
    return;
  }

  const trimmedName = name.trim();
  const trimmedEmail = email.toLowerCase().trim();
  const trimmedUsername = username ? username.toLowerCase().trim() : '';

  // Check if Username already exists
  if (trimmedUsername) {
    const usernameExists = await User.findOne({ username: trimmedUsername });
    if (usernameExists) {
      res.status(409).json({ success: false, message: 'Այս Օգտանունը (Username) արդեն զբաղված է: / That Username is already taken.' });
      return;
    }
  }

  // Check if email already exists
  const emailExists = await User.findOne({ email: trimmedEmail });
  if (emailExists) {
    res.status(409).json({ success: false, message: 'Այս էլ. հասցեով (Email) հաշիվ արդեն գոյություն ունի: / An account with that email already exists.' });
    return;
  }

  // Process invite code bonus (+100 Coins for both inviter & new user),
  // blocking re-grant if this email/phone previously soft-deleted an account
  let initialCoins = 0;
  const emailHash = sha256Hex(trimmedEmail);
  const phoneHash = normalizedPhone ? sha256Hex(normalizedPhone) : undefined;
  const priorTombstone = await DeletedAccountTombstone.findOne({
    $or: [{ emailHash }, ...(phoneHash ? [{ phoneHash }] : [])],
  });

  if (!priorTombstone && inviteCode && typeof inviteCode === 'string' && inviteCode.trim()) {
    const cleanInvite = inviteCode.trim().toLowerCase();
    const escapedInvite = cleanInvite.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const inviter = await User.findOne({
      $or: [
        { username: cleanInvite },
        { name: new RegExp(`^${escapedInvite}$`, 'i') }
      ]
    });
    if (inviter) {
      inviter.treeoCoins = (inviter.treeoCoins || 0) + 100;
      await inviter.save();
      initialCoins = 100;
    }
  }

  const userLang = (req.body.locale as 'hy' | 'en' | 'ru') || 'hy';

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

  const user = new User({
    name: trimmedName,
    username: trimmedUsername || undefined,
    email: trimmedEmail,
    password,
    phone: normalizedPhone,
    phoneCountry: phoneCountry ? String(phoneCountry).toUpperCase().slice(0, 4) : undefined,
    phoneVerified: isPhoneVerified,
    contactEmail,
    accountType: accountType || 'personal',
    role: accountType === 'business' ? 'business_owner' : 'user',
    treeoCoins: initialCoins,
    inviteBonusClaimed: initialCoins > 0,
    locale: userLang,
    emailVerificationToken: hashedToken,
    emailVerificationExpire: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  await user.save();

  const frontendUrl = process.env.FRONTEND_URL || 'https://treeo.am';
  const verifyUrl = `${frontendUrl}/verify-email?token=${rawToken}`;
  const template = getVerifyEmailTemplate({ name: user.name, link: verifyUrl, lang: userLang });

  await sendEmail({
    email: user.email,
    subject: template.subject,
    message: template.text,
    html: template.html,
  });

  await createAndSetTokens(res, user, req);

  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    user: userPayload(user),
  });
});

// ─── Check Availability ──────────────────────────────────────────────────────
export const checkAvailability = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { username, email } = req.query;

  // Display names do not need to be globally unique across users or businesses
  const nameTaken = false;
  let usernameTaken = false;
  let emailTaken = false;

  if (typeof username === 'string' && username.trim()) {
    const usernameMatch = await User.findOne({ username: username.toLowerCase().trim() });
    if (usernameMatch) usernameTaken = true;
  }

  if (typeof email === 'string' && email.trim()) {
    const emailMatch = await User.findOne({ email: email.toLowerCase().trim() });
    if (emailMatch) emailTaken = true;
  }

  const isTaken = usernameTaken || emailTaken;

  res.json({
    success: true,
    available: !isTaken,
    usernameTaken,
    emailTaken,
    nameTaken,
  });
});

// ─── Login (email OR username) ────────────────────────────────────────────────
export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ success: false, message: 'Please provide email/username and password' });
    return;
  }

  const identifier = email.trim().toLowerCase();
  const isEmail = identifier.includes('@');

  // Find user by email OR username, always include password
  const user = await User.findOne(
    isEmail ? { email: identifier } : { username: identifier }
  ).select('+password');

  if (!user) {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
    return;
  }

  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) {
    const waitMinutes = Math.max(1, Math.ceil((user.lockUntil.getTime() - now.getTime()) / 60000));
    res.status(423).json({
      success: false,
      code: 'ACCOUNT_LOCKED',
      lockUntil: user.lockUntil,
      message: `Too many failed login attempts. Try again in ${waitMinutes} minute(s).`,
    });
    return;
  }

  const passwordValid = user.password ? await user.matchPassword(password) : false;
  if (!passwordValid) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    user.failedLoginAttempts = attempts;
    if (attempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      user.failedLoginAttempts = 0;
    }
    await user.save();
    res.status(401).json({ success: false, message: 'Invalid credentials' });
    return;
  }

  // Clear brute-force lockout counters after valid password
  if (user.failedLoginAttempts || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
  }

  // Block suspended/disabled staff logins explicitly
  if (user.role === 'staff' && user.staffAccessEnabled === false) {
    res.status(403).json({
      success: false,
      code: 'STAFF_ACCESS_DISABLED',
      message: 'Ձեր աշխատակցային մուտքը արգելափակված է կամ կասեցված է հիմնական ադմինի կողմից։',
    });
    return;
  }

  // Lifecycle checks: frozen & pending_deletion
  if (user.accountStatus === 'frozen') {
    if (user.autoUnfreezeAt && user.autoUnfreezeAt <= now) {
      user.accountStatus = 'active';
      user.frozenAt = undefined;
      user.autoUnfreezeAt = undefined;
      await user.save();
      await Business.updateMany({ owner: user._id, verified: true }, { $set: { active: true } });
    } else {
      await user.save();
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_FROZEN',
        accountStatus: 'frozen',
        frozenAt: user.frozenAt,
        autoUnfreezeAt: user.autoUnfreezeAt,
        message: 'Your account is temporarily frozen.',
      });
      return;
    }
  } else if (user.accountStatus === 'pending_deletion') {
    if (user.scheduledPurgeAt && user.scheduledPurgeAt <= now) {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_PURGED',
        message: 'Account recovery window has expired.',
      });
      return;
    }
    await user.save();
    res.status(403).json({
      success: false,
      code: 'ACCOUNT_PENDING_DELETION',
      accountStatus: 'pending_deletion',
      deletedAt: user.deletedAt,
      scheduledPurgeAt: user.scheduledPurgeAt,
      coinsZeroed: true,
      message: 'Your account is scheduled for deletion and can be restored within the recovery window.',
    });
    return;
  } else {
    if (user.role === 'staff' || user.role === 'admin') {
      const loginIp = req.ip ? String(req.ip).slice(0, 64) : undefined;
      const loginUa = req.headers['user-agent'] ? String(req.headers['user-agent']).slice(0, 220) : undefined;
      user.lastLoginAt = new Date();
      if (loginIp) user.lastLoginIp = loginIp;
      if (loginUa) user.lastLoginUserAgent = loginUa;
    }
    await user.save();
  }

  if (user.role === 'staff' || user.role === 'admin') {
    const loginIp = req.ip ? String(req.ip).slice(0, 64) : undefined;
    const loginUa = req.headers['user-agent'] ? String(req.headers['user-agent']).slice(0, 220) : undefined;
    await AuditLog.create({
      action: user.role === 'staff' ? 'STAFF_LOGIN' : 'ADMIN_LOGIN',
      category: 'auth',
      performedBy: user._id,
      performedByName: user.name,
      performedByEmail: user.email,
      performedByRole: user.role,
      targetType: 'User',
      targetId: user._id,
      targetName: user.name,
      summary:
        user.role === 'staff'
          ? `Աշխատակից «${user.name}»-ը մուտք գործեց աշխատակիցների վահանակ`
          : `Հիմնական ադմին «${user.name}»-ը մուտք գործեց վահանակ`,
      ipAddress: loginIp,
      userAgent: loginUa,
      details: {
        staffTitle: user.staffTitle || undefined,
      },
    }).catch(() => {});
  }

  const accessToken = await createAndSetTokens(res, user, req);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    token: accessToken,
    user: userPayload(user),
  });
});

// ─── Logout ───────────────────────────────────────────────────────────────────
export const logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const refreshTokenRaw = req.cookies?.treeo_rt;
  if (refreshTokenRaw) {
    const tokenHash = crypto.createHash('sha256').update(refreshTokenRaw).digest('hex');
    await RefreshToken.updateOne({ tokenHash }, { isRevoked: true });
  }
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});

// ─── Refresh Token ────────────────────────────────────────────────────────────
export const refreshTokenHandler = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const refreshTokenRaw = req.cookies?.treeo_rt;
  if (!refreshTokenRaw) {
    clearAuthCookies(res);
    res.status(401).json({ success: false, message: 'Refresh token required' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(refreshTokenRaw).digest('hex');
  const existingToken = await RefreshToken.findOne({
    tokenHash,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });

  if (!existingToken) {
    clearAuthCookies(res);
    res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
    return;
  }

  // Revoke old refresh token (rotation)
  existingToken.isRevoked = true;
  await existingToken.save();

  const user = await User.findById(existingToken.user);
  if (
    !user ||
    user.accountStatus === 'frozen' ||
    user.accountStatus === 'pending_deletion' ||
    (user.role === 'staff' && user.staffAccessEnabled === false)
  ) {
    clearAuthCookies(res);
    res.status(401).json({ success: false, message: 'Account unavailable or inactive' });
    return;
  }

  const accessToken = await createAndSetTokens(res, user, req);

  res.status(200).json({
    success: true,
    token: accessToken,
    user: userPayload(user),
  });
});

// ─── Get current user (/auth/me) ─────────────────────────────────────────────
export const getCurrentUser = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    const user = await User.findById(req.user?.id);

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    // Automatically upgrade active admin/staff sessions holding older short-lived tokens
    let upgradedToken: string | undefined;
    if (isPersistentConsoleRole(user.role)) {
      const expSeconds = Number(req.user?.exp || 0);
      const nowSeconds = Math.floor(Date.now() / 1000);
      const remainingSeconds = expSeconds > nowSeconds ? expSeconds - nowSeconds : 0;
      if (!expSeconds || remainingSeconds < 180 * 24 * 60 * 60) {
        upgradedToken = signAccessToken(user);
        res.cookie('treeo_at', upgradedToken, getCookieOptions(false, true));
      }
    }

    res.status(200).json({
      success: true,
      ...(upgradedToken ? { token: upgradedToken } : {}),
      user: userPayload(user),
    });
  }
);

// ─── Update user profile ──────────────────────────────────────────────────────
export const updateProfile = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    const { name, phone, phoneCountry, phoneVerificationToken, bio, avatar, location } = req.body;

    const existing = await User.findById(req.user?.id);
    if (!existing) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const updateFields: Record<string, any> = {
      updatedAt: new Date(),
    };
    if (name !== undefined) updateFields.name = name;
    if (bio !== undefined) updateFields.bio = bio;
    if (avatar !== undefined) updateFields.avatar = avatar;
    if (location !== undefined) updateFields.location = location;

    if (phone !== undefined) {
      if (phone === '' || phone === null) {
        updateFields.phone = '';
        updateFields.phoneVerified = false;
      } else {
        if (!validatePhone(String(phone))) {
          res.status(400).json({ success: false, message: 'Please provide a valid phone number' });
          return;
        }
        const normalizedPhone = normalizePhoneE164(String(phone));
        updateFields.phone = normalizedPhone;
        if (phoneCountry) {
          updateFields.phoneCountry = String(phoneCountry).toUpperCase().slice(0, 4);
        }
        if (phoneVerificationToken && verifyPhoneVerificationToken(String(phoneVerificationToken), normalizedPhone)) {
          updateFields.phoneVerified = true;
        } else if (existing.phone !== normalizedPhone) {
          updateFields.phoneVerified = false;
        }
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user?.id,
      updateFields,
      { new: true, runValidators: true }
    );

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: userPayload(user),
    });
  }
);

// ─── Change password ──────────────────────────────────────────────────────────
export const changePassword = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ success: false, message: 'Please provide current and new passwords' });
      return;
    }

    const passCheck = validatePasswordPolicy(newPassword);
    if (!passCheck.valid) {
      res.status(400).json({ success: false, message: passCheck.message });
      return;
    }

    const user = await User.findById(req.user?.id).select('+password');
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      res.status(400).json({ success: false, message: 'Incorrect current password' });
      return;
    }

    user.password = newPassword;
    await user.save();

    // Revoke all active refresh tokens for this user on password change
    await RefreshToken.updateMany({ user: user._id }, { isRevoked: true });
    await createAndSetTokens(res, user);

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  }
);

// ─── Forgot Password ──────────────────────────────────────────────────────────
export const forgotPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { email } = req.body;
  const reqLang: 'hy' | 'ru' | 'en' =
    req.body?.locale === 'hy' ? 'hy' : req.body?.locale === 'ru' ? 'ru' : 'en';

  if (!email || typeof email !== 'string') {
    const invalidEmailMsg =
      reqLang === 'hy'
        ? 'Խնդրում ենք մուտքագրել վավեր էլ․ հասցե'
        : reqLang === 'ru'
          ? 'Пожалуйста, укажите корректный email'
          : 'Please provide a valid email address';
    res.status(400).json({ success: false, message: invalidEmailMsg });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail });

  const resetMessages = {
    en: 'If an account with that email exists, a password reset link has been sent.',
    hy: 'Եթե նշված էլ․ հասցեով հաշիվ գոյություն ունի, գաղտնաբառի վերականգնման հղումը ուղարկվել է։',
    ru: 'Если аккаунт с таким email существует, ссылка для сброса пароля отправлена.',
  } as const;

  // Generic response to prevent user enumeration
  const genericResponse = {
    success: true,
    message: resetMessages[reqLang],
  };

  if (!user) {
    res.status(200).json(genericResponse);
    return;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpire = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry
  await user.save();

  const userLang = (req.body.locale as 'hy' | 'en' | 'ru') || user.locale || 'hy';
  const frontendUrl = process.env.FRONTEND_URL || 'https://treeo.am';
  const resetUrl = `${frontendUrl}/reset-password?token=${rawToken}`;

  const template = getResetPasswordTemplate({ name: user.name, link: resetUrl, lang: userLang });

  await sendEmail({
    email: user.email,
    subject: template.subject,
    message: template.text,
    html: template.html,
  });

  res.status(200).json(genericResponse);
});

// ─── Reset Password ───────────────────────────────────────────────────────────
export const resetPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { token, password } = req.body;

  if (!token || !password) {
    res.status(400).json({ success: false, message: 'Token and new password are required' });
    return;
  }

  const passCheck = validatePasswordPolicy(password);
  if (!passCheck.valid) {
    res.status(400).json({ success: false, message: passCheck.message });
    return;
  }

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpire: { $gt: new Date() },
  });

  if (!user) {
    res.status(400).json({ success: false, message: 'Invalid or expired password reset token' });
    return;
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  // Revoke active sessions & issue new ones
  await RefreshToken.updateMany({ user: user._id }, { isRevoked: true });
  await createAndSetTokens(res, user);

  res.status(200).json({
    success: true,
    message: 'Password reset successfully',
    user: userPayload(user),
  });
});

// ─── Send Email Verification ──────────────────────────────────────────────────
export const sendEmailVerification = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const user = await User.findById(req.user?.id);

  if (!user) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  if (user.verified) {
    res.status(400).json({ success: false, message: 'Email is already verified' });
    return;
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

  user.emailVerificationToken = hashedToken;
  user.emailVerificationExpire = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  await user.save();

  const userLang = (req.body.locale as 'hy' | 'en' | 'ru') || user.locale || 'hy';
  const frontendUrl = process.env.FRONTEND_URL || 'https://treeo.am';
  const verifyUrl = `${frontendUrl}/verify-email?token=${rawToken}`;

  const template = getVerifyEmailTemplate({ name: user.name, link: verifyUrl, lang: userLang });

  await sendEmail({
    email: user.email,
    subject: template.subject,
    message: template.text,
    html: template.html,
  });

  res.status(200).json({
    success: true,
    message: 'Verification email sent',
  });
});

// ─── Verify Email ─────────────────────────────────────────────────────────────
export const verifyEmail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { token } = req.body;

  if (!token) {
    res.status(400).json({ success: false, message: 'Verification token is required' });
    return;
  }

  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpire: { $gt: new Date() },
  });

  if (!user) {
    res.status(400).json({ success: false, message: 'Invalid or expired email verification token' });
    return;
  }

  user.verified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpire = undefined;
  await user.save();

  // Transition any awaiting_email businesses owned by this user to pending_review
  await Business.updateMany(
    { owner: user._id, onboardingStatus: 'awaiting_email' },
    { $set: { onboardingStatus: 'pending_review', updatedAt: new Date() } }
  );

  await createAndSetTokens(res, user, req);

  res.status(200).json({
    success: true,
    message: 'Email verified successfully',
    user: userPayload(user),
  });
});

// ─── OAuth Callback Handler ───────────────────────────────────────────────────
export const oauthSuccessCallback = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const frontendUrl = process.env.FRONTEND_URL || 'https://treeo.am';
  if (!req.user) {
    res.redirect(`${frontendUrl}/signin?error=oauth_failed`);
    return;
  }

  // Handle frozen / pending_deletion accounts gracefully for OAuth logins
  const now = new Date();
  if (req.user.accountStatus === 'frozen') {
    if (req.user.autoUnfreezeAt && req.user.autoUnfreezeAt <= now) {
      req.user.accountStatus = 'active';
      req.user.frozenAt = undefined;
      req.user.autoUnfreezeAt = undefined;
      await req.user.save();
      await Business.updateMany({ owner: req.user._id, verified: true }, { $set: { active: true } });
    } else {
      const restoreToken = jwt.sign(
        { scope: 'restore_oauth', id: req.user._id },
        getJwtSecret(),
        { expiresIn: '15m' }
      );
      const until = req.user.autoUnfreezeAt ? new Date(req.user.autoUnfreezeAt).toISOString() : '';
      res.redirect(`${frontendUrl}/signin?restoreToken=${encodeURIComponent(restoreToken)}&status=frozen&until=${encodeURIComponent(until)}`);
      return;
    }
  } else if (req.user.accountStatus === 'pending_deletion') {
    if (req.user.scheduledPurgeAt && req.user.scheduledPurgeAt <= now) {
      res.redirect(`${frontendUrl}/signin?error=account_purged`);
      return;
    }
    const restoreToken = jwt.sign(
      { scope: 'restore_oauth', id: req.user._id },
      getJwtSecret(),
      { expiresIn: '15m' }
    );
    const until = req.user.scheduledPurgeAt ? new Date(req.user.scheduledPurgeAt).toISOString() : '';
    res.redirect(`${frontendUrl}/signin?restoreToken=${encodeURIComponent(restoreToken)}&status=pending_deletion&until=${encodeURIComponent(until)}`);
    return;
  }

  // Ensure user.verified is true for OAuth logins in case any legacy account was missing it
  if (!req.user.verified) {
    req.user.verified = true;
    await req.user.save();
  }

  await createAndSetTokens(res, req.user, req);
  res.redirect(`${frontendUrl}/dashboard`);
});

// ─── Temporary Freeze Account (30 days) ───────────────────────────────────────
export const freezeAccount = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const userId = req.user?.id;
  const { password, confirmation } = req.body;

  if (!userId) {
    res.status(401).json({ success: false, message: 'Not authenticated' });
    return;
  }

  const user = await User.findById(userId).select('+password');
  if (!user) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  if (user.password) {
    if (!password || !(await user.matchPassword(password))) {
      res.status(401).json({ success: false, message: 'Incorrect password' });
      return;
    }
  } else if (confirmation !== 'FREEZE') {
    res.status(400).json({ success: false, message: 'Please confirm with FREEZE' });
    return;
  }

  const now = new Date();
  const autoUnfreezeAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  user.accountStatus = 'frozen';
  user.frozenAt = now;
  user.autoUnfreezeAt = autoUnfreezeAt;
  await user.save();

  // Temporarily hide owned businesses during freeze (preserving Treeo Coins & verification)
  await Business.updateMany({ owner: userId }, { $set: { active: false, updatedAt: now } });
  await RefreshToken.updateMany({ user: userId }, { $set: { isRevoked: true } });

  await AuditLog.create({
    action: 'FREEZE_ACCOUNT',
    performedBy: user._id,
    targetType: 'User',
    targetId: user._id,
    details: { autoUnfreezeAt, preservedCoins: user.treeoCoins || 0 },
  });

  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    accountStatus: 'frozen',
    autoUnfreezeAt,
    message: 'Account frozen for 30 days. Your Treeo Coins are preserved.',
  });
});

// ─── Soft Delete Account (Zeroes Coins Immediately + 30-day Recovery) ─────────
export const deleteAccount = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const userId = req.user?.id;
  const { confirmation, password, acknowledgeCoinLoss } = req.body;

  if (!userId) {
    res.status(401).json({ success: false, message: 'Not authenticated' });
    return;
  }

  if (confirmation !== 'DELETE') {
    res.status(400).json({ success: false, message: 'Please type DELETE to confirm account deletion' });
    return;
  }

  if (acknowledgeCoinLoss === false) {
    res.status(400).json({
      success: false,
      message: 'Please acknowledge that your Treeo Coins will be permanently zeroed upon deletion.',
    });
    return;
  }

  const user = await User.findById(userId).select('+password');
  if (!user) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  if (user.password) {
    if (!password || !(await user.matchPassword(password))) {
      res.status(401).json({ success: false, message: 'Incorrect password' });
      return;
    }
  }

  const now = new Date();
  const scheduledPurgeAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const previousCoins = user.treeoCoins || 0;

  // Record email/phone hash to block repeat invite-bonus farming after deletion
  const emailHash = sha256Hex(user.email.toLowerCase().trim());
  const phoneHash = user.phone ? sha256Hex(normalizePhoneE164(user.phone)) : undefined;
  await DeletedAccountTombstone.findOneAndUpdate(
    { emailHash },
    {
      emailHash,
      ...(phoneHash ? { phoneHash } : {}),
      hadInviteBonus: true,
      zeroedCoins: previousCoins,
      createdAt: now,
    },
    { upsert: true, new: true }
  );

  // Immediately and permanently zero Treeo Coins & enter 30-day recovery window
  user.treeoCoins = 0;
  user.accountStatus = 'pending_deletion';
  user.deletedAt = now;
  user.scheduledPurgeAt = scheduledPurgeAt;
  user.frozenAt = undefined;
  user.autoUnfreezeAt = undefined;
  await user.save();

  await Business.updateMany({ owner: userId }, { $set: { active: false, updatedAt: now } });
  await RefreshToken.updateMany({ user: userId }, { $set: { isRevoked: true } });

  await AuditLog.create({
    action: 'SOFT_DELETE_ACCOUNT',
    performedBy: user._id,
    targetType: 'User',
    targetId: user._id,
    details: { previousCoinsZeroed: previousCoins, scheduledPurgeAt },
  });

  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    accountStatus: 'pending_deletion',
    scheduledPurgeAt,
    coinsZeroed: true,
    message: 'Account scheduled for permanent deletion in 30 days. Treeo Coins have been zeroed.',
  });
});

// ─── Restore Frozen or Soft-Deleted Account ───────────────────────────────────
export const restoreAccount = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { email, password, restoreToken } = req.body;

  let user: any = null;

  if (restoreToken) {
    try {
      const decoded = jwt.verify(String(restoreToken), getJwtSecret()) as { scope?: string; id?: string };
      if (decoded?.scope !== 'restore_oauth' || !decoded.id) {
        res.status(401).json({ success: false, message: 'Invalid or expired restore token' });
        return;
      }
      user = await User.findById(decoded.id);
    } catch {
      res.status(401).json({ success: false, message: 'Invalid or expired restore token' });
      return;
    }
  } else {
    if (!email || !password) {
      res.status(400).json({ success: false, message: 'Email/username and password are required' });
      return;
    }
    const identifier = String(email).trim().toLowerCase();
    const isEmail = identifier.includes('@');
    user = await User.findOne(isEmail ? { email: identifier } : { username: identifier }).select('+password');

    if (!user) {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
      return;
    }

    const now = new Date();
    if (user.lockUntil && user.lockUntil > now) {
      res.status(423).json({ success: false, message: 'Too many failed attempts. Please try again later.' });
      return;
    }

    const valid = user.password ? await user.matchPassword(password) : false;
    if (!valid) {
      const attempts = (user.failedLoginAttempts || 0) + 1;
      user.failedLoginAttempts = attempts;
      if (attempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        user.failedLoginAttempts = 0;
      }
      await user.save();
      res.status(401).json({ success: false, message: 'Invalid credentials' });
      return;
    }
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
  }

  if (!user) {
    res.status(404).json({ success: false, message: 'Account not found' });
    return;
  }

  const now = new Date();
  if (user.accountStatus === 'pending_deletion' && user.scheduledPurgeAt && user.scheduledPurgeAt <= now) {
    res.status(403).json({ success: false, code: 'ACCOUNT_PURGED', message: 'Account recovery window has expired.' });
    return;
  }

  const priorStatus = user.accountStatus || 'active';
  user.accountStatus = 'active';
  user.frozenAt = undefined;
  user.autoUnfreezeAt = undefined;
  user.deletedAt = undefined;
  user.scheduledPurgeAt = undefined;
  await user.save();

  await Business.updateMany({ owner: user._id, verified: true }, { $set: { active: true, updatedAt: now } });

  await AuditLog.create({
    action: 'RESTORE_ACCOUNT',
    performedBy: user._id,
    targetType: 'User',
    targetId: user._id,
    details: { restoredFrom: priorStatus, remainingCoins: user.treeoCoins || 0 },
  });

  const accessToken = await createAndSetTokens(res, user, req);

  res.status(200).json({
    success: true,
    message: 'Account restored successfully',
    token: accessToken,
    user: userPayload(user),
  });
});

// ─── Active Sessions & Logout All Devices ─────────────────────────────────────
export const getSessions = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ success: false, message: 'Not authenticated' });
    return;
  }

  const sessions = await RefreshToken.find({
    user: userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .select('userAgent ipAddress lastUsedAt createdAt expiresAt')
    .sort({ lastUsedAt: -1, createdAt: -1 })
    .limit(20);

  res.status(200).json({
    success: true,
    data: sessions,
  });
});

export const logoutAllDevices = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ success: false, message: 'Not authenticated' });
    return;
  }

  await RefreshToken.updateMany({ user: userId, isRevoked: false }, { $set: { isRevoked: true } });
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: 'Signed out from all active devices',
  });
});

// ─── Send Phone OTP ───────────────────────────────────────────────────────────
export const sendPhoneOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { phone, purpose = 'business_register', locale = 'hy' } = req.body;

  if (!phone || !validatePhone(String(phone))) {
    res.status(400).json({
      success: false,
      message: 'Please provide a valid international phone number (e.g. +37499123456)',
    });
    return;
  }

  const normalizedPhone = normalizePhoneE164(String(phone));
  const safePurpose = ['signup', 'business_register', 'phone_change'].includes(purpose)
    ? (purpose as 'signup' | 'business_register' | 'phone_change')
    : 'business_register';

  // Enforce 60-second resend cooldown per phone + purpose
  const recentOtp = await PhoneOtp.findOne({
    phone: normalizedPhone,
    purpose: safePurpose,
    verifiedAt: { $exists: false },
    createdAt: { $gt: new Date(Date.now() - 60 * 1000) },
  }).sort({ createdAt: -1 });

  if (recentOtp) {
    const waitSec = Math.max(1, Math.ceil((recentOtp.createdAt.getTime() + 60000 - Date.now()) / 1000));
    res.status(429).json({
      success: false,
      message: `Please wait ${waitSec}s before requesting a new verification code.`,
      retryAfterSeconds: waitSec,
    });
    return;
  }

  const authUser = await tryOptionalAuth(req);
  const otpCode = crypto.randomInt(100000, 1000000).toString();
  const codeHash = crypto.createHash('sha256').update(otpCode).digest('hex');

  await PhoneOtp.create({
    phone: normalizedPhone,
    user: authUser?.id || undefined,
    purpose: safePurpose,
    codeHash,
    attempts: 0,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });

  const safeLocale: 'hy' | 'en' | 'ru' =
    locale === 'en' || locale === 'ru' ? locale : 'hy';

  const result = await sendOtpSms({
    phone: normalizedPhone,
    code: otpCode,
    locale: safeLocale,
    purpose: safePurpose,
  });

  res.status(200).json({
    success: true,
    phone: normalizedPhone,
    expiresInSeconds: 300,
    mock: result.mock,
    message: 'Verification code sent to phone',
  });
});

// ─── Verify Phone OTP ─────────────────────────────────────────────────────────
export const verifyPhoneOtp = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { phone, code, phoneCountry, purpose = 'business_register' } = req.body;

  if (!phone || !validatePhone(String(phone))) {
    res.status(400).json({ success: false, message: 'Invalid phone number' });
    return;
  }

  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    res.status(400).json({ success: false, message: 'Verification code must be 6 digits' });
    return;
  }

  const normalizedPhone = normalizePhoneE164(String(phone));
  const safePurpose = ['signup', 'business_register', 'phone_change'].includes(purpose)
    ? (purpose as 'signup' | 'business_register' | 'phone_change')
    : 'business_register';

  const otpRecord = await PhoneOtp.findOne({
    phone: normalizedPhone,
    purpose: safePurpose,
    verifiedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    res.status(400).json({ success: false, message: 'Verification code is invalid or expired' });
    return;
  }

  if (otpRecord.attempts >= 5) {
    res.status(429).json({ success: false, message: 'Too many failed attempts. Please request a new code.' });
    return;
  }

  const candidateHash = crypto.createHash('sha256').update(cleanCode).digest('hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  const expectedBuf = Buffer.from(otpRecord.codeHash, 'hex');
  const isMatch = candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf);

  if (!isMatch) {
    otpRecord.attempts += 1;
    await otpRecord.save();
    res.status(400).json({
      success: false,
      message: 'Incorrect verification code',
      attemptsRemaining: Math.max(0, 5 - otpRecord.attempts),
    });
    return;
  }

  otpRecord.verifiedAt = new Date();
  await otpRecord.save();

  const authUser = await tryOptionalAuth(req);
  if (authUser?.id) {
    await User.findByIdAndUpdate(authUser.id, {
      phone: normalizedPhone,
      phoneVerified: true,
      ...(phoneCountry ? { phoneCountry: String(phoneCountry).toUpperCase().slice(0, 4) } : {}),
    });
    if (safePurpose === 'business_register') {
      await Business.updateMany(
        { owner: authUser.id, phone: normalizedPhone },
        { $set: { phoneVerified: true } }
      );
    }
  }

  const phoneVerificationToken = signPhoneVerificationToken(normalizedPhone, safePurpose);

  res.status(200).json({
    success: true,
    phone: normalizedPhone,
    phoneVerified: true,
    phoneVerificationToken,
    message: 'Phone number verified successfully',
  });
});
