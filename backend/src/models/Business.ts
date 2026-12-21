import mongoose, { Schema, Document } from 'mongoose';
import { generateSlug } from '../utils/validators.js';

export interface IBusiness extends Document {
  name: string;
  slug: string;
  description: string;
  category: mongoose.Types.ObjectId;
  owner: mongoose.Types.ObjectId;
  email: string;
  phone: string;
  website?: string;
  logo?: string;
  images?: string[];
  address: string;
  city: string;
  country: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  rating: number;
  reviewCount: number;
  views: number;
  savedCount: number;
  tags?: string[];
  verified: boolean;
  featured: boolean;
  active: boolean;
  plan?: string;
  services?: Array<{
    name: string;
    description?: string;
    price: number;
    duration?: string;
  }>;
  menu?: Array<{
    _id?: mongoose.Types.ObjectId;
    name: string;
    description?: string;
    ingredients?: string;
    price: number;
    weight?: string;
    category?: string;
    image?: string;
    isPromoted?: boolean;
    isSpecialOffer?: boolean;
    specialPrice?: number;
    promoTagline?: string;
    promotedUntil?: Date;
  }>;
  sets?: Array<{
    _id?: mongoose.Types.ObjectId;
    name: string;
    description?: string;
    ingredients?: string;
    price: number;
    weight?: string;
    pax?: number;
    image?: string;
    isPromoted?: boolean;
    isSpecialOffer?: boolean;
    specialPrice?: number;
    promoTagline?: string;
    promotedUntil?: Date;
  }>;
  promotions?: Array<{
    _id?: mongoose.Types.ObjectId;
    type:
    | 'premium_logo_slider'
    | 'menu_dish_ad'
    | 'menu_showcase_logo'
    | 'recommended_restaurant'
    | 'discover_badge_map'
    | 'nearby_map_slider'
    | 'hero_banner'
    | 'vip_package';
    title: string;
    targetItemId?: string;
    targetItemName?: string;
    targetItemImage?: string;
    targetItemPrice?: number;
    originalPrice?: number;
    specialPrice?: number;
    badgeLabel?: string;
    ribbonStatus?: string;
    badgeColor?: string;
    foldColor?: string;
    targetItemType?: string;
    tagline?: string;
    pricePaid: number;
    durationDays: number;
    active: boolean;
    startsAt: Date;
    expiresAt: Date;
    priorityOrder?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    grantedByAdmin?: boolean;
    grantedByRole?: 'admin' | 'staff';
    grantedById?: mongoose.Types.ObjectId;
    grantedByName?: string;
    impressions?: number;
    clicks?: number;
    status?: 'active' | 'expired' | 'cancelled';
    expiredAt?: Date;
    cancelledAt?: Date;
    dismissedNotice?: boolean;
  }>;
  isPromoted?: boolean;
  promotedUntil?: Date;
  adTier?: 'none' | 'boost' | 'vip' | 'spotlight';
  highlights?: Array<{
    imageUrl: string;
    title: string;
    description?: string;
    stories?: any[];
    offers?: any[];
  }>;
  layoutConfig?: {
    themeColor?: string;
    displayLogo?: boolean;
    displayGallery?: boolean;
    layoutType?: string;
  };
  metadata?: Record<string, any>;
  embedding?: number[];
  premiumSlider?: {
    active: boolean;
    expiresAt?: Date;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    grantedByRole?: 'admin' | 'staff';
    grantedByName?: string;
  };
  featuredSlider?: {
    active: boolean;
    expiresAt?: Date;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    status?: string;
    statusLabel?: string;
    badgeColor?: string;
    foldColor?: string;
    grantedByRole?: 'admin' | 'staff';
    grantedByName?: string;
  };
  menuShowcase?: {
    active: boolean;
    expiresAt?: Date;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    status?: string;
    statusLabel?: string;
    badgeColor?: string;
    foldColor?: string;
    grantedByRole?: 'admin' | 'staff';
    grantedByName?: string;
  };
  discoverBoost?: {
    active: boolean;
    expiresAt?: Date;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    status?: string;
    badgeLabel?: string;
    badgeColor?: string;
    foldColor?: string;
    grantedByRole?: 'admin' | 'staff';
    grantedByName?: string;
  };
  nearbySliderBoost?: {
    active: boolean;
    expiresAt?: Date;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    badgeLabel?: string;
    grantedByRole?: 'admin' | 'staff';
    grantedByName?: string;
  };
  adLimits?: {
    maxMenuSpecialOffers?: number;
  };
  venueSubtype?: 'restaurant' | 'restaurant_and_banquet' | 'banquet_hall';
  menuCoinsPercent?: number;
  requestedExternalPlaceId?: mongoose.Types.ObjectId;
  phoneVerified?: boolean;
  onboardingStatus?: 'awaiting_email' | 'pending_review' | 'approved' | 'rejected';
  approvedByRole?: 'admin' | 'staff';
  approvedByName?: string;
  ownerActivatedAt?: Date;
  ownerActivatedByName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const businessSchema = new Schema<IBusiness>({
  name: {
    type: String,
    required: [true, 'Please provide a business name'],
    trim: true,
  },
  slug: {
    type: String,
    unique: true,
    lowercase: true,
  },
  description: {
    type: String,
  },
  category: {
    type: Schema.Types.ObjectId,
    ref: 'Category',
    required: true,
  },
  owner: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  email: {
    type: String,
    required: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Please provide a valid email'],
  },
  phone: {
    type: String,
  },
  website: String,
  logo: String,
  images: [String],
  address: {
    type: String,
  },
  city: {
    type: String,
  },
  country: {
    type: String,
    required: true,
  },
  coordinates: {
    latitude: Number,
    longitude: Number,
  },
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5,
  },
  reviewCount: {
    type: Number,
    default: 0,
  },
  views: {
    type: Number,
    default: 0,
  },
  savedCount: {
    type: Number,
    default: 0,
  },
  tags: [String],
  verified: {
    type: Boolean,
    default: false,
  },
  featured: {
    type: Boolean,
    default: false,
  },
  active: {
    type: Boolean,
    default: true,
  },
  services: [{
    name: { type: String, required: true },
    description: String,
    price: { type: Number, required: true },
    duration: String,
  }],
  menu: [{
    name: { type: String, required: true },
    description: String,
    ingredients: String,
    price: { type: Number, required: true },
    weight: String,
    category: String,
    image: String,
    isPromoted: { type: Boolean, default: false },
    isSpecialOffer: { type: Boolean, default: false },
    specialPrice: Number,
    promoTagline: String,
    promotedUntil: Date,
  }],
  sets: [{
    name: { type: String, required: true },
    description: String,
    ingredients: String,
    price: { type: Number, required: true },
    weight: String,
    pax: { type: Number, default: 2 },
    image: String,
    isPromoted: { type: Boolean, default: false },
    isSpecialOffer: { type: Boolean, default: false },
    specialPrice: Number,
    promoTagline: String,
    promotedUntil: Date,
  }],
  promotions: [{
    type: {
      type: String,
      enum: [
        'premium_logo_slider',
        'menu_dish_ad',
        'menu_showcase_logo',
        'recommended_restaurant',
        'discover_badge_map',
        'nearby_map_slider',
        'hero_banner',
        'vip_package',
      ],
      required: true,
    },
    title: { type: String, required: true },
    targetItemId: String,
    targetItemName: String,
    targetItemImage: String,
    targetItemPrice: Number,
    originalPrice: Number,
    specialPrice: Number,
    badgeLabel: String,
    ribbonStatus: String,
    badgeColor: String,
    foldColor: String,
    targetItemType: String,
    tagline: String,
    pricePaid: { type: Number, default: 0 },
    durationDays: { type: Number, default: 14 },
    active: { type: Boolean, default: true },
    startsAt: { type: Date, default: Date.now },
    expiresAt: Date,
    priorityOrder: { type: Number, default: 9999 },
    isPinned: { type: Boolean, default: false },
    pinnedPosition: Number,
    grantedByAdmin: { type: Boolean, default: false },
    grantedByRole: { type: String, enum: ['admin', 'staff'] },
    grantedById: { type: Schema.Types.ObjectId, ref: 'User' },
    grantedByName: String,
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['active', 'expired', 'cancelled'],
      default: 'active',
    },
    expiredAt: Date,
    cancelledAt: Date,
    dismissedNotice: { type: Boolean, default: false },
  }],
  isPromoted: {
    type: Boolean,
    default: false,
  },
  promotedUntil: Date,
  adTier: {
    type: String,
    enum: ['none', 'boost', 'vip', 'spotlight'],
    default: 'none',
  },
  highlights: [{
    imageUrl: { type: String, required: true },
    title: { type: String, required: true },
    description: String,
    stories: [{ type: Schema.Types.ObjectId, ref: 'Story' }],
    offers: [{ type: Schema.Types.ObjectId, ref: 'Offer' }],
    isActive: { type: Boolean, default: true },
    link: { type: String },
    ringColor: { type: String }
  }],
  layoutConfig: {
    themeColor: { type: String, default: '#0f172a' },
    displayLogo: { type: Boolean, default: true },
    displayGallery: { type: Boolean, default: true },
    layoutType: { type: String, default: 'standard' },
  },
  metadata: Schema.Types.Mixed,
  embedding: {
    type: [Number],
    index: false,
  },
  premiumSlider: {
    active: { type: Boolean, default: false },
    expiresAt: { type: Date },
    order: { type: Number, default: 9999 },
    isPinned: { type: Boolean, default: false },
    pinnedPosition: { type: Number },
    grantedByRole: { type: String, enum: ['admin', 'staff'] },
    grantedByName: { type: String },
  },
  featuredSlider: {
    active: { type: Boolean, default: false },
    expiresAt: { type: Date },
    order: { type: Number, default: 9999 },
    isPinned: { type: Boolean, default: false },
    pinnedPosition: { type: Number },
    status: { type: String, default: 'none' },
    statusLabel: { type: String, default: '' },
    badgeColor: { type: String, default: '' },
    foldColor: { type: String, default: '' },
    grantedByRole: { type: String, enum: ['admin', 'staff'] },
    grantedByName: { type: String },
  },
  menuShowcase: {
    active: { type: Boolean, default: false },
    expiresAt: { type: Date },
    order: { type: Number, default: 9999 },
    isPinned: { type: Boolean, default: false },
    pinnedPosition: { type: Number },
    status: { type: String, default: 'none' },
    statusLabel: { type: String, default: '' },
    badgeColor: { type: String, default: '' },
    foldColor: { type: String, default: '' },
    grantedByRole: { type: String, enum: ['admin', 'staff'] },
    grantedByName: { type: String },
  },
  discoverBoost: {
    active: { type: Boolean, default: false },
    expiresAt: { type: Date },
    order: { type: Number, default: 9999 },
    isPinned: { type: Boolean, default: false },
    pinnedPosition: { type: Number },
    status: { type: String, default: 'none' },
    badgeLabel: { type: String, default: '' },
    badgeColor: { type: String, default: '' },
    foldColor: { type: String, default: '' },
    grantedByRole: { type: String, enum: ['admin', 'staff'] },
    grantedByName: { type: String },
  },
  nearbySliderBoost: {
    active: { type: Boolean, default: false },
    expiresAt: { type: Date },
    order: { type: Number, default: 9999 },
    isPinned: { type: Boolean, default: false },
    pinnedPosition: { type: Number },
    badgeLabel: { type: String, default: '' },
    grantedByRole: { type: String, enum: ['admin', 'staff'] },
    grantedByName: { type: String },
  },
  adLimits: {
    maxMenuSpecialOffers: { type: Number },
  },
  venueSubtype: {
    type: String,
    enum: ['restaurant', 'restaurant_and_banquet', 'banquet_hall'],
    default: 'restaurant',
  },
  menuCoinsPercent: {
    type: Number,
    min: [0, 'Menu coins percent cannot be negative'],
    max: [5, 'Menu coins percent cannot exceed 5%'],
  },
  requestedExternalPlaceId: {
    type: Schema.Types.ObjectId,
    ref: 'ExternalPlace',
  },
  phoneVerified: {
    type: Boolean,
    default: false,
  },
  onboardingStatus: {
    type: String,
    enum: ['awaiting_email', 'pending_review', 'approved', 'rejected'],
    default: 'pending_review',
  },
  approvedByRole: {
    type: String,
    enum: ['admin', 'staff'],
  },
  approvedByName: String,
  ownerActivatedAt: Date,
  ownerActivatedByName: String,
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Create slug from name (supporting Armenian & Cyrillic transliteration)
businessSchema.pre('save', async function (next) {
  if (!this.slug) {
    const baseSlug = generateSlug(this.name);
    let uniqueSlug = baseSlug;
    let counter = 1;

    const BusinessModel = this.constructor as mongoose.Model<any>;

    while (true) {
      const existing = await BusinessModel.findOne({ slug: uniqueSlug });
      if (!existing || existing._id.equals(this._id)) {
        break;
      }
      uniqueSlug = `${baseSlug}-${counter}`;
      counter++;
    }
    this.slug = uniqueSlug;
  }
  next();
});

// Indexes for better query performance
businessSchema.index({ city: 1, country: 1 });
businessSchema.index({ category: 1 });
businessSchema.index({ owner: 1 });
businessSchema.index({ featured: 1, verified: 1 });

export default mongoose.model<IBusiness>('Business', businessSchema);
