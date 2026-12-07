import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Business from '../models/Business.js';
import Category from '../models/Category.js';
import Subscription from '../models/Subscription.js';
import BusinessLocation from '../models/BusinessLocation.js';
import PageVisit from '../models/PageVisit.js';
import DailySummary from '../models/DailySummary.js';
import Offer from '../models/Offer.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { tryOptionalAuth } from '../middleware/auth.js';
import { triggerOnboardingWebhook } from '../utils/n8n.js';
import { isValidCity } from '../utils/locationValidator.js';
import { normalizePhoneE164, validateEmail, validatePhone } from '../utils/validators.js';
import { verifyPhoneVerificationToken } from '../utils/tokenUtils.js';

const ALLOWED_BUSINESS_UPDATE_FIELDS = [
  'name',
  'description',
  'category',
  'email',
  'phone',
  'website',
  'logo',
  'images',
  'address',
  'city',
  'country',
  'coordinates',
  'latitude',
  'longitude',
  'services',
  'menu',
  'sets',
  'highlights',
  'layoutConfig',
  'metadata',
  'tags',
] as const;

async function canViewUnpublishedBusiness(req: Request, business: any): Promise<boolean> {
  if (business.verified && business.active) {
    return true;
  }
  const authUser = await tryOptionalAuth(req);
  if (!authUser) {
    return false;
  }
  if (authUser.role === 'admin') {
    return true;
  }
  const ownerId =
    business.owner && typeof business.owner === 'object' && business.owner._id
      ? business.owner._id.toString()
      : business.owner?.toString();
  return Boolean(ownerId && ownerId === authUser.id);
}

// Get all businesses
export const getBusinesses = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { category, city, search, featured, featuredSliderOnly, maxPrice, premiumOnly, sort, page = 1, limit = 10 } = req.query;

  const filter: any = { active: true, verified: true };

  if (premiumOnly === 'true') {
    const premiumSubs = await Subscription.find({ plan: { $in: ['premium', 'standard'] }, status: 'active' }).select('business');
    const premiumBizIds = premiumSubs.map(sub => sub.business);
    filter._id = { $in: premiumBizIds };
  }

  if (featuredSliderOnly === 'true') {
    filter['featuredSlider.active'] = true;
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { 'featuredSlider.expiresAt': { $gt: new Date() } },
          { 'featuredSlider.expiresAt': { $exists: false } },
          { 'featuredSlider.expiresAt': null },
        ],
      },
    ];
  }

  if (category) {
    if (category.toString().match(/^[0-9a-fA-F]{24}$/)) {
      filter.category = category;
    } else {
      const foundCategory = await Category.findOne({ slug: category.toString().toLowerCase() });
      if (foundCategory) {
        filter.category = foundCategory._id;
      } else {
        filter.category = new mongoose.Types.ObjectId(); // force fail if category slug not found
      }
    }
  }

  if (city) {
    const escapedCity = city.toString().trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cityRegex = new RegExp(`^${escapedCity}$`, 'i');
    const branchBizIds = await BusinessLocation.find({
      active: { $ne: false },
      city: cityRegex,
    }).distinct('business');
    filter.$and = [
      ...(filter.$and || []),
      {
        $or: [
          { city: cityRegex },
          ...(branchBizIds.length > 0 ? [{ _id: { $in: branchBizIds } }] : []),
        ],
      },
    ];
  }

  if (featured) {
    filter.featured = featured === 'true';
  }

  if (maxPrice) {
    const priceLimit = parseFloat(maxPrice as string);
    if (!isNaN(priceLimit)) {
      filter.$or = [
        { 'services.price': { $lte: priceLimit } },
        { 'menu.price': { $lte: priceLimit } }
      ];
    }
  }

  if (search) {
    const searchStr = (search as string).trim();
    const escaped = searchStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchRegex = { $regex: escaped, $options: 'i' };
    const searchConditions: any[] = [
      { name: searchRegex },
      { description: searchRegex },
      { city: searchRegex },
      { address: searchRegex },
      { slug: searchRegex },
      { tags: searchRegex },
    ];

    const matchingCategories = await Category.find({
      $or: [{ name: searchRegex }, { slug: searchRegex }]
    }).select('_id');
    if (matchingCategories.length > 0) {
      searchConditions.push({ category: { $in: matchingCategories.map(c => c._id) } });
    }

    if (filter.$or) {
      // If we already have a price filter, combine them with $and
      filter.$and = [
        ...(filter.$and || []),
        { $or: filter.$or },
        { $or: searchConditions }
      ];
      delete filter.$or;
    } else {
      filter.$or = searchConditions;
    }
  }

  const pageNum = parseInt(page as string) || 1;
  const limitNum = parseInt(limit as string) || 10;
  const skip = (pageNum - 1) * limitNum;

  let businessesQuery = Business.find(filter)
    .populate('category', 'name slug icon')
    .populate('owner', 'name email')
    .skip(skip)
    .limit(limitNum);

  if (sort === '-rating') {
    businessesQuery = businessesQuery.sort({ isPromoted: -1, rating: -1, reviewCount: -1, featured: -1 });
  } else if (sort === 'featuredSliderOrder') {
    businessesQuery = businessesQuery.sort({ 'featuredSlider.order': 1 });
  } else {
    businessesQuery = businessesQuery.sort({ isPromoted: -1, featured: -1, createdAt: -1 });
  }

  const businesses = await businessesQuery;

  const total = await Business.countDocuments(filter);
  const now = new Date();

  const populatedBusinesses = await Promise.all(businesses.map(async (biz) => {
    try {
      const sub = await Subscription.findOne({ business: biz._id, status: 'active' });
      const locations = await BusinessLocation.find({ business: biz._id }).sort({ isPrimary: -1, createdAt: 1 });
      const plan = sub ? sub.plan : 'starter';
      const bizObj = biz.toObject() as any;
      bizObj.plan = plan;
      bizObj.locations = locations || [];

      const activePromos = Array.isArray(bizObj.promotions)
        ? bizObj.promotions.filter((p: any) => p.active && (!p.expiresAt || new Date(p.expiresAt) > now))
        : [];
      const hasPromotedFlag = Boolean(bizObj.isPromoted && (!bizObj.promotedUntil || new Date(bizObj.promotedUntil) > now));
      const hasFeaturedSlider = Boolean(bizObj.featuredSlider?.active && (!bizObj.featuredSlider.expiresAt || new Date(bizObj.featuredSlider.expiresAt) > now));

      bizObj.activePromotions = activePromos;
      bizObj.hasPaidPromo = hasPromotedFlag || activePromos.length > 0;
      bizObj.featuredSlider = hasFeaturedSlider ? bizObj.featuredSlider : { active: false };
      bizObj.isPromoted = bizObj.hasPaidPromo || hasFeaturedSlider;
      if (!bizObj.adTier || bizObj.adTier === 'none') {
        bizObj.adTier = bizObj.isPromoted ? 'boost' : 'none';
      }

      // Filter heavy base64 image data URLs (> 100KB) from list responses to keep payload light (< 50KB) and prevent proxy ECONNRESET
      if (Array.isArray(bizObj.images)) {
        bizObj.images = bizObj.images.map((img: string) => {
          if (typeof img === 'string' && img.startsWith('data:image') && img.length > 100000) {
            return '';
          }
          return img;
        }).filter(Boolean);
      }

      if (typeof bizObj.logo === 'string' && bizObj.logo.startsWith('data:image') && bizObj.logo.length > 100000) {
        bizObj.logo = '';
      }

      if (Array.isArray(bizObj.highlights)) {
        bizObj.highlights = bizObj.highlights.map((h: any) => {
          if (h && typeof h.imageUrl === 'string' && h.imageUrl.startsWith('data:image') && h.imageUrl.length > 100000) {
            return { ...h, imageUrl: '' };
          }
          return h;
        });
      }

      return bizObj;
    } catch (e) {
      const bizObj = biz.toObject() as any;
      bizObj.plan = 'starter';
      bizObj.locations = [];
      return bizObj;
    }
  }));

  res.status(200).json({
    success: true,
    data: populatedBusinesses,
    pagination: {
      current: pageNum,
      total: Math.ceil(total / limitNum),
      count: businesses.length,
      total_count: total,
    },
  });
});

// Get business by ID
export const getBusinessById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const business = await Business.findById(req.params.id)
    .populate('category')
    .populate('owner', 'name email phone');

  if (!business || !(await canViewUnpublishedBusiness(req, business))) {
    res.status(404).json({ success: false, message: 'Business not found' });
    return;
  }

  const sub = await Subscription.findOne({ business: business._id, status: 'active' });
  const locations = await BusinessLocation.find({ business: business._id }).sort({ isPrimary: -1, createdAt: 1 });
  const plan = sub ? sub.plan : 'starter';

  const bizObj = business.toObject() as any;
  bizObj.plan = plan;
  bizObj.locations = locations;

  res.status(200).json({
    success: true,
    data: bizObj,
  });
});

// Get business by slug
export const getBusinessBySlug = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const slugOrId = req.params.slug;
    let business = await Business.findOne({ slug: slugOrId })
      .populate('category')
      .populate('owner', 'name email phone')
      .populate('highlights.stories')
      .populate('highlights.offers');

    if (!business && mongoose.Types.ObjectId.isValid(slugOrId)) {
      business = await Business.findById(slugOrId)
        .populate('category')
        .populate('owner', 'name email phone')
        .populate('highlights.stories')
        .populate('highlights.offers');
    }

    if (!business || !(await canViewUnpublishedBusiness(req, business))) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    if (business.verified && business.active) {
      await Business.updateOne({ _id: business._id }, { $inc: { views: 1 } });
      business.views = (business.views || 0) + 1;
    }

    // Log the visit asynchronously
    PageVisit.create({ business: business._id }).catch(err => {
      console.error("Failed to log page visit:", err);
    });

    const sub = await Subscription.findOne({ business: business._id, status: 'active' });
    const locations = await BusinessLocation.find({ business: business._id, active: { $ne: false } }).sort({ isPrimary: -1, createdAt: 1 });
    const offers = await Offer.find({ business: business._id }).sort({ createdAt: -1 });
    const plan = sub ? sub.plan : 'starter';

    const bizObj = business.toObject() as any;
    bizObj.plan = plan;
    bizObj.locations = locations;
    bizObj.offers = offers;

    const now = new Date();
    const activePromos = Array.isArray(bizObj.promotions)
      ? bizObj.promotions.filter((p: any) => p.active && (!p.expiresAt || new Date(p.expiresAt) > now))
      : [];
    const hasPromotedFlag = Boolean(bizObj.isPromoted && (!bizObj.promotedUntil || new Date(bizObj.promotedUntil) > now));
    const hasFeaturedSlider = Boolean(bizObj.featuredSlider?.active && (!bizObj.featuredSlider.expiresAt || new Date(bizObj.featuredSlider.expiresAt) > now));
    bizObj.activePromotions = activePromos;
    bizObj.hasPaidPromo = hasPromotedFlag || activePromos.length > 0;
    bizObj.featuredSlider = hasFeaturedSlider ? bizObj.featuredSlider : { active: false };
    bizObj.isPromoted = bizObj.hasPaidPromo || hasFeaturedSlider;

    if (Array.isArray(bizObj.highlights)) {
      bizObj.highlights = bizObj.highlights.map((h: any) => {
        if (h) {
          if (Array.isArray(h.stories)) {
            h.stories = h.stories.filter(Boolean);
          }
          if (Array.isArray(h.offers)) {
            h.offers = h.offers.filter(Boolean);
          }
        }
        return h;
      });
    }

    res.status(200).json({
      success: true,
      data: bizObj,
    });
  }
);

// Create business
export const createBusiness = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    const {
      name,
      description,
      category,
      email,
      phone,
      address,
      city,
      country,
      website,
      services,
      menu,
      highlights,
      layoutConfig,
      coordinates,
      latitude,
      longitude,
    } = req.body;

    const missingFields = [];
    if (!name) missingFields.push('name');
    if (!description) missingFields.push('description');
    if (!category) missingFields.push('category');
    if (!email) missingFields.push('email');
    if (!phone) missingFields.push('phone');
    if (!address) missingFields.push('address');
    if (!city) missingFields.push('city');
    if (!country) missingFields.push('country');

    if (missingFields.length > 0) {
      res.status(400).json({
        success: false,
        message: `Please provide all required fields. Missing: ${missingFields.join(', ')}`,
      });
      return;
    }

    if (!validateEmail(String(email))) {
      res.status(400).json({
        success: false,
        message: 'Please provide a valid business email address',
      });
      return;
    }

    if (!validatePhone(String(phone))) {
      res.status(400).json({
        success: false,
        message: 'Please provide a valid phone number',
      });
      return;
    }

    if (!isValidCity(city)) {
      res.status(400).json({
        success: false,
        message: `Invalid city/region selected: ${city}`,
      });
      return;
    }

    // Resolve category ObjectId if needed
    let categoryId = category;
    if (!mongoose.Types.ObjectId.isValid(category)) {
      // Look up by slug directly
      let foundCategory = await Category.findOne({ slug: category });
      if (!foundCategory) {
        let cleanSlug = category.replace(/^cat-/, '').toLowerCase();
        const staticSlugMap: Record<string, string> = {
          'tech': 'technology',
          'agri': 'agriculture',
          'building-material': 'construction',
          'building_material': 'construction',
          'buildingmaterial': 'construction',
          'health': 'healthcare',
          'auto': 'automotive',
          'law': 'legal',
          'hotel': 'horeca',
          'restaurant': 'horeca',
          'food': 'horeca',
          'delivery': 'logistics',
          'transport': 'logistics',
          'spa': 'beauty',
          'school': 'education',
          'university': 'education',
          'bank': 'finance',
          'insurance': 'finance',
        };
        if (staticSlugMap[cleanSlug]) {
          cleanSlug = staticSlugMap[cleanSlug];
        }
        foundCategory = await Category.findOne({ slug: cleanSlug });

        // Last resort: try a case-insensitive partial name match
        if (!foundCategory) {
          foundCategory = await Category.findOne({
            name: { $regex: new RegExp(cleanSlug.replace(/-/g, '.*'), 'i') }
          });
        }
      }

      if (foundCategory) {
        categoryId = foundCategory._id;
      } else {
        res.status(400).json({
          success: false,
          message: `Category '${category}' not found in the database. Please ensure categories are seeded.`,
        });
        return;
      }
    }

    const finalCoordinates = coordinates || (latitude !== undefined && longitude !== undefined ? { latitude: Number(latitude), longitude: Number(longitude) } : undefined);
    const normalizedPhone = normalizePhoneE164(String(phone));
    const ownerUser = req.user?.id ? await User.findById(req.user.id).select('verified phone phoneVerified') : null;
    const phoneTokenValid =
      Boolean(req.body.phoneVerificationToken) &&
      verifyPhoneVerificationToken(String(req.body.phoneVerificationToken), normalizedPhone);
    const isPhoneVerified = Boolean(
      phoneTokenValid ||
      (ownerUser?.phoneVerified && ownerUser.phone && normalizePhoneE164(ownerUser.phone) === normalizedPhone)
    );
    const requestedExternalPlaceId =
      req.body.requestedExternalPlaceId && mongoose.Types.ObjectId.isValid(req.body.requestedExternalPlaceId)
        ? req.body.requestedExternalPlaceId
        : undefined;

    const business = new Business({
      name,
      description,
      category: categoryId,
      owner: req.user?.id,
      email,
      phone: normalizedPhone,
      address,
      city,
      country,
      website,
      services,
      menu,
      highlights,
      layoutConfig,
      coordinates: finalCoordinates,
      verified: false,
      active: true,
      phoneVerified: isPhoneVerified,
      onboardingStatus: ownerUser?.verified ? 'pending_review' : 'awaiting_email',
      ...(requestedExternalPlaceId ? { requestedExternalPlaceId } : {}),
    });

    await business.save();

    // Automatically create the primary BusinessLocation so branch #1 always exists cleanly
    await BusinessLocation.create({
      business: business._id,
      name: business.name,
      address: address || '',
      city,
      coordinates: finalCoordinates,
      phone: normalizedPhone,
      operatingHours: Array.isArray(req.body.metadata?.operatingHours) ? req.body.metadata.operatingHours : undefined,
      isPrimary: true,
      active: true,
      status: 'approved',
      ...(requestedExternalPlaceId ? { requestedExternalPlaceId } : {}),
    });

    // Increment business count in category
    await Category.findByIdAndUpdate(categoryId, { $inc: { businessCount: 1 } });

    // Trigger n8n webhook for vendor registration request
    await triggerOnboardingWebhook(business);

    res.status(201).json({
      success: true,
      message: 'Business onboarding completed. Approval request routed to administrator.',
      data: business,
    });
  }
);

// Update business
export const updateBusiness = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    let business = await Business.findById(req.params.id);

    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    // Check if user is the owner
    if (business.owner.toString() !== req.user?.id) {
      res.status(403).json({ success: false, message: 'Not authorized to update this business' });
      return;
    }

    const updateData: Record<string, any> = {};
    for (const key of ALLOWED_BUSINESS_UPDATE_FIELDS) {
      if (req.body[key] !== undefined) {
        updateData[key] = req.body[key];
      }
    }

    if (typeof req.body.active === 'boolean' && business.verified) {
      updateData.active = req.body.active;
    }

    if (updateData.email !== undefined && !validateEmail(String(updateData.email))) {
      res.status(400).json({
        success: false,
        message: 'Please provide a valid business email address',
      });
      return;
    }

    if (updateData.phone !== undefined) {
      if (!validatePhone(String(updateData.phone))) {
        res.status(400).json({
          success: false,
          message: 'Please provide a valid phone number',
        });
        return;
      }
      updateData.phone = normalizePhoneE164(String(updateData.phone));
    }

    if (updateData.city && !isValidCity(updateData.city)) {
      res.status(400).json({
        success: false,
        message: `Invalid city/region selected: ${updateData.city}`,
      });
      return;
    }

    // Resolve category ObjectId if needed
    if (updateData.category) {
      if (!mongoose.Types.ObjectId.isValid(updateData.category)) {
        // Look up by slug directly
        let foundCategory = await Category.findOne({ slug: updateData.category });
        if (!foundCategory) {
          // Try parsing slug from static format like "cat-tech" -> "technology"
          let cleanSlug = updateData.category.replace(/^cat-/, '').toLowerCase();
          const staticSlugMap: Record<string, string> = {
            'tech': 'technology',
            'agri': 'agriculture',
            'building-material': 'construction',
            'building_material': 'construction',
            'buildingmaterial': 'construction',
            'health': 'healthcare',
            'auto': 'automotive',
            'law': 'legal',
            'hotel': 'horeca',
            'restaurant': 'horeca',
            'food': 'horeca',
            'delivery': 'logistics',
            'transport': 'logistics',
            'spa': 'beauty',
            'school': 'education',
            'university': 'education',
            'bank': 'finance',
            'insurance': 'finance',
          };
          if (staticSlugMap[cleanSlug]) {
            cleanSlug = staticSlugMap[cleanSlug];
          }
          foundCategory = await Category.findOne({ slug: cleanSlug });

          // Last resort: try a case-insensitive partial name match
          if (!foundCategory) {
            foundCategory = await Category.findOne({
              name: { $regex: new RegExp(cleanSlug.replace(/-/g, '.*'), 'i') }
            });
          }
        }

        if (foundCategory) {
          updateData.category = foundCategory._id;
        } else {
          // Don't block the update — just remove category from the update payload
          // so we preserve the existing category instead of failing the entire save
          console.warn(`Category '${updateData.category}' not found, keeping existing category`);
          delete updateData.category;
        }
      }
    }

    if (!updateData.coordinates && updateData.latitude !== undefined && updateData.longitude !== undefined) {
      updateData.coordinates = {
        latitude: Number(updateData.latitude),
        longitude: Number(updateData.longitude)
      };
    }
    delete updateData.latitude;
    delete updateData.longitude;
    updateData.updatedAt = new Date();

    business = await Business.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: 'Business updated successfully',
      data: business,
    });
  }
);

// Delete business
export const deleteBusiness = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    const business = await Business.findById(req.params.id);

    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    // Check if user is the owner
    if (business.owner.toString() !== req.user?.id) {
      res.status(403).json({ success: false, message: 'Not authorized to delete this business' });
      return;
    }

    await Business.findByIdAndDelete(req.params.id);

    // Decrement business count in category
    await Category.findByIdAndUpdate(business.category, { $inc: { businessCount: -1 } });

    res.status(200).json({
      success: true,
      message: 'Business deleted successfully',
    });
  }
);

// Get my businesses
export const getMyBusinesses = asyncHandler(
  async (req: Request & { user?: any }, res: Response): Promise<void> => {
    const businesses = await Business.find({ owner: req.user?.id })
      .populate('category', 'name slug')
      .sort({ createdAt: -1 });

    const businessesWithRank = await Promise.all(businesses.map(async (biz) => {
      const bizObj = biz.toObject() as any;
      const currentViews = biz.views || 0;

      // Current Rank across all active businesses
      const higherViewsCount = await Business.countDocuments({
        active: true,
        verified: true,
        views: { $gt: currentViews }
      });
      bizObj.rank = higherViewsCount + 1;

      // Rank 1 day ago to avoid 7-day backfill zeroing
      const oneDayAgo = new Date();
      oneDayAgo.setDate(oneDayAgo.getDate() - 1);

      const PageVisit = mongoose.model('PageVisit');
      const myRecentVisits = await PageVisit.countDocuments({ business: biz._id, timestamp: { $gte: oneDayAgo } });
      const myViews1DayAgo = currentViews - myRecentVisits;

      const activeBusinesses = await Business.find({ active: true, verified: true }, '_id views');
      let higherViews1DayAgoCount = 0;

      const recentVisitsCount = await PageVisit.aggregate([
        { $match: { timestamp: { $gte: oneDayAgo } } },
        { $group: { _id: '$business', count: { $sum: 1 } } }
      ]);
      const visitMap = new Map(recentVisitsCount.map(v => [v._id.toString(), v.count]));

      for (const b of activeBusinesses) {
        if (b._id.toString() === biz._id.toString()) continue;
        const bRecentVisits = visitMap.get(b._id.toString()) || 0;
        const bViews1DayAgo = (b.views || 0) - bRecentVisits;
        if (bViews1DayAgo > myViews1DayAgo) {
          higherViews1DayAgoCount++;
        }
      }

      const rank1DayAgo = higherViews1DayAgoCount + 1;

      if (bizObj.rank < rank1DayAgo) bizObj.rankTrend = 'up'; // Rank improved (e.g. 15 -> 8)
      else if (bizObj.rank > rank1DayAgo) bizObj.rankTrend = 'down'; // Rank worsened (e.g. 8 -> 15)
      else {
        // If rank is exactly the same, but we got recent visits, let's show a subtle up trend!
        if (myRecentVisits > 0) bizObj.rankTrend = 'up';
        else bizObj.rankTrend = 'flat';
      }

      return bizObj;
    }));

    res.status(200).json({
      success: true,
      data: businessesWithRank,
    });
  }
);

// Rate business
export const rateBusiness = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { rating } = req.body;
    if (rating === undefined || rating < 1 || rating > 5) {
      res.status(400).json({ success: false, message: 'Please provide a valid rating between 1 and 5' });
      return;
    }

    const business = await Business.findById(req.params.id);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const currentReviewCount = business.reviewCount || 0;
    const currentRating = business.rating || 0;

    const newReviewCount = currentReviewCount + 1;
    const newRating = ((currentRating * currentReviewCount) + rating) / newReviewCount;

    business.rating = Math.round(newRating * 10) / 10;
    business.reviewCount = newReviewCount;

    await business.save();

    res.status(200).json({
      success: true,
      message: 'Rating submitted successfully',
      data: {
        rating: business.rating,
        reviewCount: business.reviewCount,
      },
    });
  }
);

// ─── GET Business Analytics ──────────────────────────────────────────
export const getBusinessAnalytics = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const { period } = req.query; // '1d', '7d', '1m', '3m', '6m', '1y', 'all'

    let startDate = new Date();
    if (period === '1d') startDate.setDate(startDate.getDate() - 1);
    else if (period === '7d') startDate.setDate(startDate.getDate() - 7);
    else if (period === '14d') startDate.setDate(startDate.getDate() - 14);
    else if (period === '1m') startDate.setMonth(startDate.getMonth() - 1);
    else if (period === '3m') startDate.setMonth(startDate.getMonth() - 3);
    else if (period === '6m') startDate.setMonth(startDate.getMonth() - 6);
    else if (period === '1y') startDate.setFullYear(startDate.getFullYear() - 1);
    else if (period === 'all') startDate = new Date(0); // Epoch

    const matchStage: any = { business: new mongoose.Types.ObjectId(id) };
    if (period !== 'all') {
      matchStage.timestamp = { $gte: startDate };
    }

    // Determine grouping based on period
    let format = "%Y-%m-%d"; // default daily
    if (period === '1d') format = "%Y-%m-%d %H:00"; // hourly
    else if (period === '1y' || period === 'all') format = "%Y-%m"; // monthly

    const visits = await PageVisit.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: { $dateToString: { format, date: "$timestamp" } },
          views: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const data = visits.map(v => ({
      date: v._id,
      views: v.views
    }));

    res.status(200).json({
      success: true,
      data
    });
  }
);

// ─── Calendar / Daily Summaries ──────────────────────────────────────
export const getCalendarSummaries = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const { month } = req.query; // YYYY-MM
    
    const filter: any = { business: new mongoose.Types.ObjectId(id) };
    if (month && typeof month === 'string') {
      filter.date = { $regex: `^${month}` }; // Matches "YYYY-MM-DD"
    }

    const summaries = await DailySummary.find(filter).sort({ date: 1 });
    
    res.status(200).json({
      success: true,
      data: summaries
    });
  }
);

export const updateDailySummary = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id, date } = req.params;
    const { summary, isClosed, stats } = req.body;

    const summaryDoc = await DailySummary.findOneAndUpdate(
      { business: new mongoose.Types.ObjectId(id), date },
      { summary, isClosed, stats },
      { new: true, upsert: true }
    );

    res.status(200).json({
      success: true,
      data: summaryDoc
    });
  }
);

// Check if a business is closed on a specific date (Public)
export const checkBusinessDateStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const { date } = req.query; // YYYY-MM-DD

    if (!date || typeof date !== 'string') {
      res.status(400).json({ success: false, message: 'Please provide a valid date' });
      return;
    }

    const summaryDoc = await DailySummary.findOne({
      business: new mongoose.Types.ObjectId(id),
      date
    });

    res.status(200).json({
      success: true,
      isClosed: summaryDoc ? summaryDoc.isClosed : false,
      summary: summaryDoc ? summaryDoc.summary : ''
    });
  }
);

// Toggle save (bookmark) a business — increments/decrements savedCount
export const toggleSaveBusiness = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { action } = req.body; // "save" | "unsave"

  if (!id || !id.match(/^[0-9a-fA-F]{24}$/)) {
    res.status(400).json({ success: false, message: 'Invalid business ID' });
    return;
  }

  const increment = action === 'unsave' ? -1 : 1;

  const updated = await Business.findByIdAndUpdate(
    id,
    { $inc: { savedCount: increment } },
    { new: true, select: 'savedCount' }
  );

  if (!updated) {
    res.status(404).json({ success: false, message: 'Business not found' });
    return;
  }

  // Clamp to 0 if it went negative
  if (updated.savedCount < 0) {
    await Business.findByIdAndUpdate(id, { $set: { savedCount: 0 } });
    updated.savedCount = 0;
  }

  res.status(200).json({ success: true, savedCount: updated.savedCount });
});

// @desc    Get businesses for premium slider
// @route   GET /api/businesses/slider-businesses
// @access  Public
export const getPremiumSliderBusinesses = asyncHandler(async (req: Request, res: Response) => {
  const businesses = await Business.find({
    'premiumSlider.active': true,
    $or: [
      { 'premiumSlider.expiresAt': { $gt: new Date() } },
      { 'premiumSlider.expiresAt': { $exists: false } },
      { 'premiumSlider.expiresAt': null }
    ]
  }).select('id name slug logo').sort({ 'premiumSlider.order': 1 });

  res.status(200).json({ success: true, count: businesses.length, data: businesses });
});

// @desc    Get showcase menus, dishes, sets & promoted food ads for homepage & /menus
// @route   GET /api/businesses/showcase-menus
// @access  Public
export const getShowcaseMenus = asyncHandler(async (req: Request, res: Response) => {
  const now = new Date();
  const offerBizIds = await Offer.distinct('business');
  const businesses = await Business.find({
    active: true,
    verified: true,
    $or: [
      { 'menu.0': { $exists: true } },
      { 'sets.0': { $exists: true } },
      { 'promotions.0': { $exists: true } },
      { _id: { $in: offerBizIds } },
    ],
  })
    .populate('category', 'name slug')
    .select('name slug logo images metadata shortDescription description city address locations rating reviewCount menu sets services promotions isPromoted promotedUntil adTier featuredSlider')
    .sort({ isPromoted: -1, rating: -1 })
    .limit(60);

  const bizIds = businesses.map((b) => b._id);
  const [offersAgg, activePaidSubs] = await Promise.all([
    Offer.aggregate([
      { $match: { business: { $in: bizIds } } },
      { $group: { _id: '$business', count: { $sum: 1 } } },
    ]),
    Subscription.find({
      business: { $in: bizIds },
      plan: { $in: ['standard', 'premium'] },
      status: 'active',
      $or: [
        { endDate: { $gt: now } },
        { endDate: { $exists: false } },
        { endDate: null },
      ],
    })
      .select('business plan')
      .lean(),
  ]);
  const offersCountMap = new Map<string, number>();
  for (const row of offersAgg) {
    offersCountMap.set(String(row._id), row.count);
  }
  const planMap = new Map<string, string>();
  for (const sub of activePaidSubs) {
    planMap.set(String(sub.business), sub.plan);
  }

  const promotedAds: any[] = [];
  const restaurants: any[] = [];
  const items: any[] = [];

  for (const biz of businesses) {
    const bObj = biz.toObject() as any;
    const activePromos = (bObj.promotions || []).filter(
      (p: any) => p.active && (!p.expiresAt || new Date(p.expiresAt) > now)
    );
    const hasFeaturedSlider = Boolean(
      bObj.featuredSlider?.active &&
        (!bObj.featuredSlider.expiresAt || new Date(bObj.featuredSlider.expiresAt) > now)
    );
    const hasPaidPromo =
      Boolean(bObj.isPromoted && (!bObj.promotedUntil || new Date(bObj.promotedUntil) > now)) ||
      activePromos.length > 0;
    const bizIsPromoted = hasPaidPromo || hasFeaturedSlider;

    const dishesList = Array.isArray(bObj.menu) ? bObj.menu : [];
    const setsList = Array.isArray(bObj.sets) ? bObj.sets : [];
    const offersCount = offersCountMap.get(String(bObj._id)) || 0;
    const coverCandidate = Array.isArray(bObj.metadata?.coverUrl)
      ? bObj.metadata.coverUrl[0]
      : bObj.metadata?.coverUrl || (Array.isArray(bObj.images) && bObj.images[0]) || '';

    restaurants.push({
      id: String(bObj._id),
      name: bObj.name,
      slug: bObj.slug,
      logo: bObj.logo || '',
      coverImage: coverCandidate || bObj.logo || '',
      city: bObj.city || 'Yerevan',
      address: bObj.address || '',
      locations: Array.isArray(bObj.locations)
        ? bObj.locations
            .filter((loc: any) => loc && loc.active !== false)
            .map((loc: any) => ({
              city: loc.city || '',
              address: loc.address || '',
              active: loc.active !== false,
            }))
        : [],
      categoryName: typeof bObj.category === 'object' ? bObj.category?.name : bObj.category || 'HoReCa',
      shortDescription: bObj.shortDescription || bObj.description?.slice(0, 110) || '',
      rating: bObj.rating || 0,
      reviewCount: bObj.reviewCount || 0,
      dishesCount: dishesList.length,
      setsCount: setsList.length,
      offersCount,
      plan: planMap.get(String(bObj._id)) || 'starter',
      isPromoted: bizIsPromoted,
      hasPaidPromo,
      featuredSlider: hasFeaturedSlider ? bObj.featuredSlider : null,
      adTier: bObj.adTier || 'none',
      sampleItems: [
        ...dishesList.slice(0, 2).map((d: any) => d.name),
        ...setsList.slice(0, 1).map((s: any) => s.name),
      ].filter(Boolean),
    });

    for (const promo of activePromos) {
      if (promo.type === 'menu_dish_ad' || promo.type === 'vip_package') {
        promotedAds.push({
          id: `promo-${promo._id}`,
          promoId: promo._id,
          type: promo.targetItemType || 'dish',
          name: promo.targetItemName || promo.title,
          tagline: promo.tagline || promo.title,
          price: promo.targetItemPrice || 0,
          image: promo.targetItemImage || bObj.logo || '',
          businessId: bObj._id,
          businessName: bObj.name,
          businessSlug: bObj.slug,
          businessLogo: bObj.logo || '',
          businessCity: bObj.city || 'Yerevan',
          rating: bObj.rating || 0,
          isAd: true,
        });
      }
    }

    for (const dish of dishesList) {
      const dishPromoted = Boolean(
        dish.isPromoted && (!dish.promotedUntil || new Date(dish.promotedUntil) > now)
      );
      items.push({
        id: String(dish._id || `${bObj._id}-${dish.name}`),
        itemType: 'dish',
        name: dish.name,
        description: dish.description || '',
        ingredients: dish.ingredients || dish.description || '',
        price: Number(dish.price) || 0,
        weight: dish.weight || '',
        category: dish.category || 'Dish',
        image: dish.image || '',
        isPromoted: dishPromoted || bizIsPromoted,
        businessId: bObj._id,
        businessName: bObj.name,
        businessSlug: bObj.slug,
        businessLogo: bObj.logo || '',
        businessCity: bObj.city || 'Yerevan',
        rating: bObj.rating || 0,
      });
    }

    for (const setItem of setsList) {
      const setPromoted = Boolean(
        setItem.isPromoted && (!setItem.promotedUntil || new Date(setItem.promotedUntil) > now)
      );
      items.push({
        id: String(setItem._id || `${bObj._id}-set-${setItem.name}`),
        itemType: 'set',
        name: setItem.name,
        description: setItem.description || '',
        ingredients: setItem.ingredients || setItem.description || '',
        price: Number(setItem.price) || 0,
        weight: setItem.weight || '',
        pax: setItem.pax || 2,
        category: 'Set',
        image: setItem.image || '',
        isPromoted: setPromoted || bizIsPromoted,
        businessId: bObj._id,
        businessName: bObj.name,
        businessSlug: bObj.slug,
        businessLogo: bObj.logo || '',
        businessCity: bObj.city || 'Yerevan',
        rating: bObj.rating || 0,
      });
    }
  }

  // Sort promoted restaurants first, then by total dishes+sets+offers & rating
  restaurants.sort((a, b) => {
    if (a.isPromoted !== b.isPromoted) return a.isPromoted ? -1 : 1;
    const totalA = a.dishesCount + a.setsCount + a.offersCount;
    const totalB = b.dishesCount + b.setsCount + b.offersCount;
    if (totalB !== totalA) return totalB - totalA;
    return (b.rating || 0) - (a.rating || 0);
  });

  // Sort promoted items first, then items with photos & high rating
  items.sort((a, b) => {
    if (a.isPromoted !== b.isPromoted) return a.isPromoted ? -1 : 1;
    if (Boolean(a.image) !== Boolean(b.image)) return a.image ? -1 : 1;
    return (b.rating || 0) - (a.rating || 0);
  });

  res.status(200).json({
    success: true,
    data: {
      promotedAds,
      restaurants,
      items: items.slice(0, 36),
    },
  });
});

// @desc    Activate a paid promotion / ad package for a business
// @route   POST /api/businesses/:id/promotions
// @access  Private (Owner)
export const activatePromotion = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const { id } = req.params;
  const {
    type,
    title,
    targetItemId,
    targetItemName,
    targetItemImage,
    targetItemPrice,
    targetItemType,
    tagline,
    durationDays = 14,
    pricePaid,
  } = req.body;

  const allowedTypes = ['menu_dish_ad', 'recommended_restaurant', 'discover_badge_map', 'hero_banner', 'vip_package'];
  if (!type || !allowedTypes.includes(type)) {
    res.status(400).json({ success: false, message: 'Invalid promotion package type' });
    return;
  }

  let business: any = null;
  if (id === 'me') {
    business = await Business.findOne({ owner: req.user?.id });
  } else if (mongoose.Types.ObjectId.isValid(id)) {
    business = await Business.findById(id);
  }

  if (!business) {
    res.status(404).json({ success: false, message: 'Business not found' });
    return;
  }

  if (business.owner.toString() !== req.user?.id) {
    res.status(403).json({ success: false, message: 'Not authorized to promote this business' });
    return;
  }

  const days = Math.max(1, Math.min(365, Number(durationDays) || 14));
  const startsAt = new Date();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + days);

  const newPromo = {
    type,
    title: title || type,
    targetItemId: targetItemId || undefined,
    targetItemName: targetItemName || undefined,
    targetItemImage: targetItemImage || undefined,
    targetItemPrice: targetItemPrice !== undefined ? Number(targetItemPrice) : undefined,
    targetItemType: targetItemType || undefined,
    tagline: tagline || undefined,
    pricePaid: Number(pricePaid) || 0,
    durationDays: days,
    active: true,
    startsAt,
    expiresAt,
    impressions: 0,
    clicks: 0,
  };

  if (!Array.isArray(business.promotions)) {
    business.promotions = [];
  }
  business.promotions.push(newPromo as any);

  // Elevate business promotion status
  business.isPromoted = true;
  if (!business.promotedUntil || expiresAt > business.promotedUntil) {
    business.promotedUntil = expiresAt;
  }

  if (type === 'vip_package' || type === 'hero_banner') {
    business.adTier = 'spotlight';
    business.featured = true;
    business.featuredSlider = { active: true, expiresAt, order: 0 };
  } else if (type === 'recommended_restaurant') {
    if (business.adTier !== 'spotlight') business.adTier = 'vip';
    business.featured = true;
    business.featuredSlider = { active: true, expiresAt, order: business.featuredSlider?.order || 0 };
  } else if (type === 'discover_badge_map') {
    if (business.adTier === 'none') business.adTier = 'boost';
    business.featured = true;
  } else if (type === 'menu_dish_ad' && targetItemId) {
    if (business.adTier === 'none') business.adTier = 'boost';
    // Flag target dish or set as promoted
    if (Array.isArray(business.menu)) {
      business.menu.forEach((m: any) => {
        if (String(m._id) === String(targetItemId) || m.name === targetItemName) {
          m.isPromoted = true;
          m.promotedUntil = expiresAt;
        }
      });
    }
    if (Array.isArray(business.sets)) {
      business.sets.forEach((s: any) => {
        if (String(s._id) === String(targetItemId) || s.name === targetItemName) {
          s.isPromoted = true;
          s.promotedUntil = expiresAt;
        }
      });
    }
  }

  await business.save();

  res.status(201).json({
    success: true,
    message: 'Promotion activated successfully',
    data: business,
  });
});

// @desc    Deactivate / pause a promotion
// @route   DELETE /api/businesses/:id/promotions/:promoId
// @access  Private (Owner)
export const deactivatePromotion = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const { id, promoId } = req.params;

  const business: any = id === 'me'
    ? await Business.findOne({ owner: req.user?.id })
    : await Business.findById(id);

  if (!business) {
    res.status(404).json({ success: false, message: 'Business not found' });
    return;
  }

  if (business.owner.toString() !== req.user?.id) {
    res.status(403).json({ success: false, message: 'Not authorized' });
    return;
  }

  business.promotions = (business.promotions || []).map((p: any) => {
    if (String(p._id) === String(promoId)) {
      p.active = false;
    }
    return p;
  });

  const now = new Date();
  const stillActive = (business.promotions || []).filter(
    (p: any) => p.active && (!p.expiresAt || new Date(p.expiresAt) > now)
  );
  business.isPromoted = stillActive.length > 0;
  if (stillActive.length === 0) {
    business.adTier = 'none';
  }

  await business.save();

  res.status(200).json({
    success: true,
    data: business,
  });
});
