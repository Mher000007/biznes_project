import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';
import { transliterateArmenian } from '../utils/transliterate.js';

export interface IUser extends Document {
  name: string;
  username: string;
  email: string;
  contactEmail?: string;
  password: string;
  phone?: string;
  phoneCountry?: string;
  phoneVerified?: boolean;
  avatar?: string;
  bio?: string;
  businessType?: string;
  accountType?: 'personal' | 'business';
  location?: string;
  verified: boolean;
  role: 'user' | 'business_owner' | 'staff' | 'admin';
  staffTitle?: string;
  staffAccessEnabled?: boolean;
  tokenVersion?: number;
  lastLoginAt?: Date;
  lastLoginIp?: string;
  lastLoginUserAgent?: string;
  createdByAdmin?: mongoose.Types.ObjectId;
  treeoCoins?: number;
  inviteBonusClaimed?: boolean;
  accountStatus?: 'active' | 'frozen' | 'pending_deletion';
  frozenAt?: Date;
  autoUnfreezeAt?: Date;
  deletedAt?: Date;
  scheduledPurgeAt?: Date;
  failedLoginAttempts?: number;
  lockUntil?: Date;
  resetPasswordToken?: string;
  resetPasswordExpire?: Date;
  emailVerificationToken?: string;
  emailVerificationExpire?: Date;
  googleId?: string;
  facebookId?: string;
  oauthProviders?: string[];
  locale?: 'hy' | 'en' | 'ru';
  createdAt: Date;
  updatedAt: Date;
  matchPassword(enteredPassword: string): Promise<boolean>;
}

const userSchema = new Schema<IUser>({
  name: {
    type: String,
    required: [true, 'Please provide a name'],
    trim: true,
  },
  username: {
    type: String,
    unique: true,
    sparse: true,          // allows multiple docs with null/undefined username
    lowercase: true,
    trim: true,
    match: [/^[a-z0-9_]{3,30}$/, 'Username must be 3–30 characters (letters, numbers, underscore)'],
  },
  email: {
    type: String,
    required: [true, 'Please provide an email'],
    unique: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please provide a valid email'],
  },
  contactEmail: {
    type: String,
    lowercase: true,
  },
  password: {
    type: String,
    required: function (this: IUser) {
      return !this.googleId && !this.facebookId && (!this.oauthProviders || this.oauthProviders.length === 0);
    },
    minlength: [8, 'Password must be at least 8 characters long'],
    select: false,
  },
  phone: String,
  phoneCountry: String,
  phoneVerified: {
    type: Boolean,
    default: false,
  },
  avatar: String,
  bio: String,
  businessType: String,
  accountType: {
    type: String,
    enum: ['personal', 'business'],
    default: 'personal',
  },
  location: String,
  verified: {
    type: Boolean,
    default: false,
  },
  role: {
    type: String,
    enum: ['user', 'business_owner', 'staff', 'admin'],
    default: 'user',
  },
  staffTitle: {
    type: String,
    trim: true,
  },
  staffAccessEnabled: {
    type: Boolean,
    default: true,
  },
  tokenVersion: {
    type: Number,
    default: 0,
  },
  lastLoginAt: Date,
  lastLoginIp: String,
  lastLoginUserAgent: String,
  createdByAdmin: {
    type: Schema.Types.ObjectId,
    ref: 'User',
  },
  treeoCoins: {
    type: Number,
    default: 0,
    min: 0,
  },
  inviteBonusClaimed: {
    type: Boolean,
    default: false,
  },
  accountStatus: {
    type: String,
    enum: ['active', 'frozen', 'pending_deletion'],
    default: 'active',
  },
  frozenAt: Date,
  autoUnfreezeAt: Date,
  deletedAt: Date,
  scheduledPurgeAt: Date,
  failedLoginAttempts: {
    type: Number,
    default: 0,
  },
  lockUntil: Date,
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  emailVerificationToken: String,
  emailVerificationExpire: Date,
  googleId: {
    type: String,
    unique: true,
    sparse: true,
  },
  facebookId: {
    type: String,
    unique: true,
    sparse: true,
  },
  oauthProviders: [String],
  locale: {
    type: String,
    enum: ['hy', 'en', 'ru'],
    default: 'hy',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
    return;
  }
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

// Auto-generate username from name if not provided
userSchema.pre('save', function (next) {
  if (!this.username && this.name) {
    const transliterated = transliterateArmenian(this.name, 'en');
    const base = transliterated
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .replace(/^_+|_+$/g, '');
    const prefix = base || 'user';
    const suffix = Math.floor(Math.random() * 9000) + 1000;
    this.username = `${prefix}_${suffix}`.substring(0, 30);
  }
  next();
});

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword: string): Promise<boolean> {
  return await bcrypt.compare(enteredPassword, this.password);
};

export default mongoose.model<IUser>('User', userSchema);
