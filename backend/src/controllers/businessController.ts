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
import {
  sortWithPinnedSlots,
  isSectionActive,
  getActivePromotions,
  syncBusinessPromotionFlags,
  clearUnusedMenuItemFlags,
  sanitizeMenuItemsForResponse,
  expireStalePromotionsOnDoc,
} from '../utils/promotionSort.js';
import { runPromotionExpiryMaintenance } from '../utils/accountLifecycleJob.js';
import {
  normalizeVenueSubtype,
  clampMenuCoinsPercent,
  getVenueCoinsConfig,
  resolveMenuCoinsPercent,
} from '../utils/menuLoyalty.js';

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
  'venueSubtype',
  'menuCoinsPercent',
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
  await runPromotionExpiryMaintenance();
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

      const activePromos = getActivePromotions(bizObj.promotions, now);
      const hasFeaturedSlider = isSectionActive(bizObj.featuredSlider, now);
      const hasMenuShowcase = isSectionActive(bizObj.menuShowcase, now);
      const hasDiscoverBoost = isSectionActive(bizObj.discoverBoost, now);
      const hasNearbySliderBoost = isSectionActive(bizObj.nearbySliderBoost, now);

      const hasFeaturedPromo =
        hasFeaturedSlider ||
        activePromos.some((p: any) =>
          ['recommended_restaurant', 'vip_package', 'hero_banner'].includes(p.type)
        );
      const hasDiscoverPromo =
        hasDiscoverBoost ||
        activePromos.some((p: any) =>
          ['discover_badge_map', 'vip_package', 'hero_banner'].includes(p.type)
        );
      const hasMenuShowcasePromo =
        hasMenuShowcase ||
        activePromos.some((p: any) =>
          ['menu_showcase_logo', 'vip_package', 'hero_banner'].includes(p.type)
        );
      const hasNearbySliderPromo =
        hasNearbySliderBoost ||
        activePromos.some((p: any) =>
          ['nearby_map_slider', 'vip_package', 'hero_banner'].includes(p.type)
        );
      const hasMenuDishPromo = activePromos.some((p: any) =>
        ['menu_dish_ad', 'vip_package'].includes(p.type)
      );

      bizObj.activePromotions = activePromos;
      bizObj.hasFeaturedPromo = hasFeaturedPromo;
      bizObj.hasDiscoverPromo = hasDiscoverPromo;
      bizObj.hasMenuShowcasePromo = hasMenuShowcasePromo;
      bizObj.hasNearbySliderPromo = hasNearbySliderPromo;
      bizObj.hasMenuDishPromo = hasMenuDishPromo;
      bizObj.hasPaidPromo = hasDiscoverPromo || hasFeaturedPromo || hasNearbySliderPromo;
      bizObj.featuredSlider = hasFeaturedSlider ? bizObj.featuredSlider : { active: false };
      bizObj.menuShowcase = hasMenuShowcase ? bizObj.menuShowcase : { active: false };
      bizObj.discoverBoost = hasDiscoverBoost ? bizObj.discoverBoost : { active: false };
      bizObj.nearbySliderBoost = hasNearbySliderBoost ? bizObj.nearbySliderBoost : { active: false };
      bizObj.isPromoted = hasDiscoverPromo;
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

  const orderedBusinesses =
    sort === 'featuredSliderOrder'
      ? sortWithPinnedSlots(populatedBusinesses, (b: any) => b.featuredSlider)
      : [
          ...sortWithPinnedSlots(
            populatedBusinesses.filter((b: any) => Boolean(b.hasDiscoverPromo)),
            (b: any) => b.discoverBoost
          ),
          ...populatedBusinesses.filter((b: any) => !b.hasDiscoverPromo),
        ];

  res.status(200).json({
    success: true,
    data: orderedBusinesses,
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
  const now = new Date();

  if (expireStalePromotionsOnDoc(business, now)) {
    business.markModified('promotions');
    await business.save();
  }

  const bizObj = business.toObject() as any;
  const activePromos = getActivePromotions(bizObj.promotions, now);
  const hasPromotedFlag = Boolean(bizObj.isPromoted && (!bizObj.promotedUntil || new Date(bizObj.promotedUntil) > now));
  const hasFeaturedSlider = isSectionActive(bizObj.featuredSlider, now);
  const hasMenuShowcase = isSectionActive(bizObj.menuShowcase, now);
  const hasDiscoverBoost = isSectionActive(bizObj.discoverBoost, now);
  const hasNearbySliderBoost = isSectionActive(bizObj.nearbySliderBoost, now);

  bizObj.plan = plan;
  bizObj.locations = locations;
  bizObj.activePromotions = activePromos;
  bizObj.hasNearbySliderPromo =
    hasNearbySliderBoost ||
    activePromos.some((p: any) => ['nearby_map_slider', 'vip_package', 'hero_banner'].includes(p.type));
  bizObj.hasPaidPromo = hasPromotedFlag || activePromos.length > 0;
  bizObj.featuredSlider = hasFeaturedSlider ? bizObj.featuredSlider : { active: false };
  bizObj.menuShowcase = hasMenuShowcase ? bizObj.menuShowcase : { active: false };
  bizObj.discoverBoost = hasDiscoverBoost ? bizObj.discoverBoost : { active: false };
  bizObj.nearbySliderBoost = hasNearbySliderBoost ? bizObj.nearbySliderBoost : { active: false };
  bizObj.isPromoted = bizObj.hasPaidPromo || hasFeaturedSlider || hasMenuShowcase || hasDiscoverBoost || hasNearbySliderBoost;
  bizObj.menu = sanitizeMenuItemsForResponse(bizObj.menu, activePromos, now);
  bizObj.sets = sanitizeMenuItemsForResponse(bizObj.sets, activePromos, now);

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

    const now = new Date();
    if (expireStalePromotionsOnDoc(business, now)) {
      business.markModified('promotions');
      await business.save();
    }

    const bizObj = business.toObject() as any;
    bizObj.plan = plan;
    bizObj.locations = locations;
    bizObj.offers = offers;

    const activePromos = getActivePromotions(bizObj.promotions, now);
    const hasPromotedFlag = Boolean(bizObj.isPromoted && (!bizObj.promotedUntil || new Date(bizObj.promotedUntil) > now));
    const hasFeaturedSlider = isSectionActive(bizObj.featuredSlider, now);
    const hasMenuShowcase = isSectionActive(bizObj.menuShowcase, now);
    const hasDiscoverBoost = isSectionActive(bizObj.discoverBoost, now);
    const hasNearbySliderBoost = isSectionActive(bizObj.nearbySliderBoost, now);
    bizObj.activePromotions = activePromos;
    bizObj.hasNearbySliderPromo =
      hasNearbySliderBoost ||
      activePromos.some((p: any) => ['nearby_map_slider', 'vip_package', 'hero_banner'].includes(p.type));
    bizObj.hasPaidPromo = hasPromotedFlag || activePromos.length > 0;
    bizObj.featuredSlider = hasFeaturedSlider ? bizObj.featuredSlider : { active: false };
    bizObj.menuShowcase = hasMenuShowcase ? bizObj.menuShowcase : { active: false };
    bizObj.discoverBoost = hasDiscoverBoost ? bizObj.discoverBoost : { active: false };
    bizObj.nearbySliderBoost = hasNearbySliderBoost ? bizObj.nearbySliderBoost : { active: false };
    bizObj.isPromoted = bizObj.hasPaidPromo || hasFeaturedSlider || hasMenuShowcase || hasDiscoverBoost || hasNearbySliderBoost;
    bizObj.menu = sanitizeMenuItemsForResponse(bizObj.menu, activePromos, now);
    bizObj.sets = sanitizeMenuItemsForResponse(bizObj.sets, activePromos, now);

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
    const resolvedVenueSubtype = normalizeVenueSubtype(
      req.body.venueSubtype ?? req.body.metadata?.venueSubtype
    );
    const resolvedMenuCoinsPercent =
      req.body.menuCoinsPercent !== undefined && req.body.menuCoinsPercent !== null
        ? clampMenuCoinsPercent(req.body.menuCoinsPercent, resolvedVenueSubtype)
        : getVenueCoinsConfig(resolvedVenueSubtype).recommendedPercent;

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
      ...(req.body.metadata && typeof req.body.metadata === 'object' ? { metadata: req.body.metadata } : {}),
      venueSubtype: resolvedVenueSubtype,
      menuCoinsPercent: resolvedMenuCoinsPercent,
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

    const effectiveVenueSubtype = normalizeVenueSubtype(
      updateData.venueSubtype ?? business.venueSubtype
    );
    if (updateData.venueSubtype !== undefined) {
      updateData.venueSubtype = effectiveVenueSubtype;
    }
    if (updateData.menuCoinsPercent !== undefined) {
      updateData.menuCoinsPercent = clampMenuCoinsPercent(
        updateData.menuCoinsPercent,
        effectiveVenueSubtype
      );
    } else if (
      updateData.venueSubtype !== undefined &&
      typeof business.menuCoinsPercent === 'number'
    ) {
      const clampedExisting = clampMenuCoinsPercent(
        business.menuCoinsPercent,
        effectiveVenueSubtype
      );
      if (clampedExisting !== business.menuCoinsPercent) {
        updateData.menuCoinsPercent = clampedExisting;
      }
    }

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

    const now = new Date();
    const businessesWithRank = await Promise.all(businesses.map(async (biz) => {
      if (expireStalePromotionsOnDoc(biz, now)) {
        biz.markModified('promotions');
        await biz.save();
      }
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
  await runPromotionExpiryMaintenance();
  const businesses = await Business.find({
    'premiumSlider.active': true,
    $or: [
      { 'premiumSlider.expiresAt': { $gt: new Date() } },
      { 'premiumSlider.expiresAt': { $exists: false } },
      { 'premiumSlider.expiresAt': null }
    ]
  }).select('id name slug logo premiumSlider').sort({ 'premiumSlider.order': 1 });

  const sorted = sortWithPinnedSlots(businesses, (b: any) => b.premiumSlider);
  res.status(200).json({ success: true, count: sorted.length, data: sorted });
});

// @desc    Get showcase menus, dishes, sets & promoted food ads for homepage & /menus
// @route   GET /api/businesses/showcase-menus
// @access  Public
export const getShowcaseMenus = asyncHandler(async (req: Request, res: Response) => {
  await runPromotionExpiryMaintenance();
  const now = new Date();
  const offerBizIds = await Offer.distinct('business');
  const businesses = await Business.find({
    active: true,
    verified: true,
    $or: [
      { 'menu.0': { $exists: true } },
      { 'sets.0': { $exists: true } },
      { 'promotions.0': { $exists: true } },
      { 'menuShowcase.active': true },
      { _id: { $in: offerBizIds } },
    ],
  })
    .populate('category', 'name slug')
    .select('name slug logo images metadata shortDescription description city address locations rating reviewCount menu sets services promotions isPromoted promotedUntil adTier featuredSlider menuShowcase discoverBoost venueSubtype menuCoinsPercent')
    .sort({ isPromoted: -1, rating: -1 })
    .limit(80);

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

  const promoPackageIds = Array.from(
    new Set(
      businesses.flatMap((biz) =>
        getActivePromotions((biz as any).promotions, now)
          .filter(
            (p: any) =>
              (p.type === 'menu_dish_ad' || p.type === 'vip_package') &&
              p.targetItemType === 'package' &&
              p.targetItemId &&
              mongoose.Types.ObjectId.isValid(String(p.targetItemId))
          )
          .map((p: any) => String(p.targetItemId))
      )
    )
  );

  const promotedPackageDocs = promoPackageIds.length > 0
    ? await Offer.find({ _id: { $in: promoPackageIds } }).lean()
    : [];
  const promotedPackageMap = new Map<string, any>();
  for (const pkg of promotedPackageDocs) {
    promotedPackageMap.set(String(pkg._id), pkg);
  }

  const promotedAds: any[] = [];
  const restaurants: any[] = [];
  const items: any[] = [];

  for (const biz of businesses) {
    const bObj = biz.toObject() as any;
    const activePromos = getActivePromotions(bObj.promotions, now);
    const hasFeaturedSlider = isSectionActive(bObj.featuredSlider, now);
    const hasMenuShowcaseSection = isSectionActive(bObj.menuShowcase, now);
    const hasMenuShowcasePromo = activePromos.some((p: any) =>
      ['menu_showcase_logo', 'vip_package', 'hero_banner'].includes(p.type)
    );
    const hasAnyMenuDishAd = activePromos.some((p: any) => p.type === 'menu_dish_ad');
    const hasMenuShowcase = hasMenuShowcaseSection || hasMenuShowcasePromo;
    const hasPaidPromo = hasMenuShowcase || hasAnyMenuDishAd;
    const bizIsPromoted = hasPaidPromo;

    const dishesList = sanitizeMenuItemsForResponse(bObj.menu, activePromos, now);
    const setsList = sanitizeMenuItemsForResponse(bObj.sets, activePromos, now);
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
      venueSubtype: normalizeVenueSubtype(bObj.venueSubtype),
      menuCoinsPercent: resolveMenuCoinsPercent(bObj),
      offersCount,
      plan: planMap.get(String(bObj._id)) || 'starter',
      isPromoted: bizIsPromoted,
      hasPaidPromo,
      featuredSlider: hasFeaturedSlider ? bObj.featuredSlider : null,
      hasMenuShowcasePromo: hasMenuShowcase,
      hasMenuCardBadge: hasMenuShowcase || hasAnyMenuDishAd,
      menuShowcase: hasMenuShowcase
        ? bObj.menuShowcase?.active
          ? bObj.menuShowcase
          : { active: true, status: 'recommended', order: 9999, isPinned: false }
        : hasAnyMenuDishAd
          ? { active: true, status: 'recommended', order: 9999, isPinned: false }
          : null,
      adTier: bObj.adTier || 'none',
      sampleItems: [
        ...dishesList.slice(0, 2).map((d: any) => d.name),
        ...setsList.slice(0, 1).map((s: any) => s.name),
      ].filter(Boolean),
    });

    for (const promo of activePromos) {
      const targetsSpecificMenuItem =
        Boolean(promo.targetItemId) ||
        Boolean(promo.specialPrice) ||
        (promo.targetItemType && promo.targetItemType !== 'business');
      if ((promo.type === 'menu_dish_ad' && targetsSpecificMenuItem) || promo.type === 'vip_package') {
        const matchedPackage =
          promo.targetItemType === 'package' && promo.targetItemId
            ? promotedPackageMap.get(String(promo.targetItemId))
            : undefined;
        const matchedSource = matchedPackage
          ? undefined
          : dishesList.find((d: any) => String(d._id) === String(promo.targetItemId) || d.name === promo.targetItemName) ||
            setsList.find((s: any) => String(s._id) === String(promo.targetItemId) || s.name === promo.targetItemName);
        const packageFallbackPrice = matchedPackage
          ? (matchedPackage.pricingMode === 'per_person'
              ? Number(matchedPackage.pricePerPerson ?? matchedPackage.price ?? 0)
              : Number(matchedPackage.price ?? 0))
          : undefined;
        const regularPrice =
          Number(promo.originalPrice ?? matchedSource?.price ?? packageFallbackPrice ?? promo.targetItemPrice ?? 0) || 0;
        const promoSpecialPrice =
          typeof promo.specialPrice === 'number' && promo.specialPrice > 0
            ? promo.specialPrice
            : typeof matchedSource?.specialPrice === 'number' && matchedSource.specialPrice > 0
              ? matchedSource.specialPrice
              : undefined;
        const effectivePrice = promoSpecialPrice ?? (Number(promo.targetItemPrice ?? regularPrice) || 0);
        const foodPreviewList = matchedPackage
          ? (Array.isArray(matchedPackage.foodItems) && matchedPackage.foodItems.length > 0
              ? matchedPackage.foodItems.map((f: any) => f.name)
              : Array.isArray(matchedPackage.dishes)
                ? matchedPackage.dishes
                : [])
          : [];
        const servicePreviewList = matchedPackage
          ? (Array.isArray(matchedPackage.extraServices)
              ? matchedPackage.extraServices.map((s: any) => s.name)
              : Array.isArray(matchedPackage.inclusions)
                ? matchedPackage.inclusions
                : [])
          : [];

        promotedAds.push({
          id: `promo-${promo._id}`,
          promoId: String(promo._id),
          type: promo.targetItemType || 'dish',
          offerId:
            promo.targetItemType === 'package' && promo.targetItemId
              ? String(promo.targetItemId)
              : undefined,
          pricingMode:
            matchedPackage?.pricingMode ||
            (promo.targetItemType === 'package' ? 'per_person' : undefined),
          minGuests: matchedPackage?.minGuests ?? matchedPackage?.pax,
          maxGuests: matchedPackage?.maxGuests,
          foodCount: foodPreviewList.length,
          servicesCount: servicePreviewList.length,
          highlights: [...foodPreviewList.slice(0, 3), ...servicePreviewList.slice(0, 2)].filter(Boolean).slice(0, 4),
          description: matchedPackage?.description || matchedSource?.description || '',
          name: promo.targetItemName || matchedPackage?.packageName || promo.title,
          tagline: promo.tagline || matchedPackage?.description || promo.title,
          price: effectivePrice,
          originalPrice: promoSpecialPrice && regularPrice > promoSpecialPrice ? regularPrice : undefined,
          specialPrice: promoSpecialPrice,
          isSpecialOffer: Boolean(promoSpecialPrice || promo.type === 'menu_dish_ad'),
          badgeLabel: promo.badgeLabel || undefined,
          image: promo.targetItemImage || matchedPackage?.image || matchedSource?.image || bObj.logo || '',
          businessId: String(bObj._id),
          businessName: bObj.name,
          businessSlug: bObj.slug,
          businessLogo: bObj.logo || '',
          businessCity: bObj.city || 'Yerevan',
          rating: bObj.rating || 0,
          isAd: true,
          priorityOrder: typeof promo.priorityOrder === 'number' ? promo.priorityOrder : 9999,
          isPinned: Boolean(promo.isPinned),
          pinnedPosition: typeof promo.pinnedPosition === 'number' ? promo.pinnedPosition : undefined,
        });
      }
    }

    for (const dish of dishesList) {
      const dishPromoted = Boolean(dish.isPromoted);
      items.push({
        id: String(dish._id || `${bObj._id}-${dish.name}`),
        itemType: 'dish',
        name: dish.name,
        description: dish.description || '',
        ingredients: dish.ingredients || dish.description || '',
        price: dish.specialPrice ?? (Number(dish.price) || 0),
        originalPrice: dish.specialPrice && Number(dish.price) > dish.specialPrice ? Number(dish.price) : undefined,
        specialPrice: dish.specialPrice,
        isSpecialOffer: Boolean(dish.isSpecialOffer),
        promoTagline: dish.promoTagline,
        promoBadgeLabel: dish.promoBadgeLabel,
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
      const setPromoted = Boolean(setItem.isPromoted);
      items.push({
        id: String(setItem._id || `${bObj._id}-set-${setItem.name}`),
        itemType: 'set',
        name: setItem.name,
        description: setItem.description || '',
        ingredients: setItem.ingredients || setItem.description || '',
        price: setItem.specialPrice ?? (Number(setItem.price) || 0),
        originalPrice: setItem.specialPrice && Number(setItem.price) > setItem.specialPrice ? Number(setItem.price) : undefined,
        specialPrice: setItem.specialPrice,
        isSpecialOffer: Boolean(setItem.isSpecialOffer),
        promoTagline: setItem.promoTagline,
        promoBadgeLabel: setItem.promoBadgeLabel,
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

  // Sort menuShowcase-promoted restaurants first (honoring admin pin locks & explicit order),
  // then remaining restaurants by promotion & volume/rating
  const showcasePromotedRestaurants = sortWithPinnedSlots(
    restaurants.filter((r) => r.hasMenuShowcasePromo),
    (r) => r.menuShowcase,
    (a, b) => (b.rating || 0) - (a.rating || 0)
  );
  const menuDishPromotedRestaurants = restaurants
    .filter((r) => !r.hasMenuShowcasePromo && r.hasMenuCardBadge)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0));
  const otherRestaurants = restaurants
    .filter((r) => !r.hasMenuShowcasePromo && !r.hasMenuCardBadge)
    .sort((a, b) => {
      const totalA = a.dishesCount + a.setsCount + a.offersCount;
      const totalB = b.dishesCount + b.setsCount + b.offersCount;
      if (totalB !== totalA) return totalB - totalA;
      return (b.rating || 0) - (a.rating || 0);
    });
  const sortedRestaurants = [
    ...showcasePromotedRestaurants,
    ...menuDishPromotedRestaurants,
    ...otherRestaurants,
  ];

  const sortedPromotedAds = sortWithPinnedSlots(
    promotedAds,
    (ad) => ({
      order: ad.priorityOrder,
      isPinned: ad.isPinned,
      pinnedPosition: ad.pinnedPosition,
    }),
    (a, b) => (b.rating || 0) - (a.rating || 0)
  );

  // Sort special-offer & promoted items first, then items with photos & high rating
  items.sort((a, b) => {
    if (Boolean(a.isSpecialOffer) !== Boolean(b.isSpecialOffer)) return a.isSpecialOffer ? -1 : 1;
    if (a.isPromoted !== b.isPromoted) return a.isPromoted ? -1 : 1;
    if (Boolean(a.image) !== Boolean(b.image)) return a.image ? -1 : 1;
    return (b.rating || 0) - (a.rating || 0);
  });

  const promotedPackages = sortedPromotedAds.filter(
    (ad: any) => ad.type === 'package' && Boolean(ad.offerId)
  );

  res.status(200).json({
    success: true,
    data: {
      promotedAds: sortedPromotedAds,
      promotedPackages,
      restaurants: sortedRestaurants,
      items: items.slice(0, 48),
    },
  });
});

// @desc    Activate one or more paid promotion / ad placements for a business
// @route   POST /api/businesses/:id/promotions
// @access  Private (Owner)
export const activatePromotion = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const { id } = req.params;
  const {
    items,
    type,
    title,
    targetItemId,
    targetItemName,
    targetItemImage,
    targetItemPrice,
    originalPrice,
    specialPrice,
    badgeLabel,
    targetItemType,
    tagline,
    durationDays = 14,
    pricePaid,
  } = req.body;

  const allowedTypes = [
    'premium_logo_slider',
    'menu_dish_ad',
    'menu_showcase_logo',
    'recommended_restaurant',
    'discover_badge_map',
    'nearby_map_slider',
    'hero_banner',
    'vip_package',
  ];

  const requestedItems: Array<{
    type: string;
    title?: string;
    targetItemId?: string;
    targetItemName?: string;
    targetItemImage?: string;
    targetItemPrice?: number;
    originalPrice?: number;
    specialPrice?: number;
    badgeLabel?: string;
    targetItemType?: string;
    tagline?: string;
    durationDays?: number;
    pricePaid?: number;
  }> = Array.isArray(items) && items.length > 0
    ? items
    : type
      ? [{
          type,
          title,
          targetItemId,
          targetItemName,
          targetItemImage,
          targetItemPrice,
          originalPrice,
          specialPrice,
          badgeLabel,
          targetItemType,
          tagline,
          durationDays,
          pricePaid,
        }]
      : [];

  if (
    requestedItems.length === 0 ||
    requestedItems.some((item) => !item?.type || !allowedTypes.includes(item.type))
  ) {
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

  if (!Array.isArray(business.promotions)) {
    business.promotions = [];
  }

  const now = new Date();
  expireStalePromotionsOnDoc(business, now);
  const maxAllowedMenuOffers = business.adLimits?.maxMenuSpecialOffers;
  if (typeof maxAllowedMenuOffers === 'number' && maxAllowedMenuOffers > 0) {
    const incomingMenuDishCount = requestedItems.filter(
      (i) => i.type === 'menu_dish_ad' && (Boolean(i.targetItemId) || i.targetItemType !== 'business')
    ).length;
    if (incomingMenuDishCount > maxAllowedMenuOffers) {
      res.status(400).json({
        success: false,
        message: `You can activate up to ${maxAllowedMenuOffers} menu special offers with your current plan`,
      });
      return;
    }
  }

  const startsAt = now;

  const applyRibbonProps = (sec: any, promoObj: any, fallbackStatus?: string) => {
    if (promoObj.ribbonStatus !== undefined) {
      sec.status = promoObj.ribbonStatus || 'recommended';
    } else if (!sec.status || sec.status === 'none') {
      sec.status = fallbackStatus || 'recommended';
    }
    if (promoObj.badgeLabel !== undefined) {
      sec.statusLabel = promoObj.badgeLabel;
    }
    if (promoObj.badgeColor !== undefined) {
      sec.badgeColor = promoObj.badgeColor;
    }
    if (promoObj.foldColor !== undefined) {
      sec.foldColor = promoObj.foldColor;
    }
  };

  const applyActivePromoEffects = (promoObj: any) => {
    const expDate = promoObj.expiresAt;
    if (promoObj.type === 'vip_package' || promoObj.type === 'hero_banner') {
      business.featured = true;
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: true,
        expiresAt: expDate,
        order: business.featuredSlider?.order ?? 9999,
      };
      applyRibbonProps(business.featuredSlider, promoObj, 'recommended');
      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: true,
        expiresAt: expDate,
        order: business.premiumSlider?.order ?? 9999,
      };
    } else if (promoObj.type === 'premium_logo_slider') {
      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: true,
        expiresAt: expDate,
        order: business.premiumSlider?.order ?? 9999,
      };
    } else if (promoObj.type === 'recommended_restaurant') {
      business.featured = true;
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: true,
        expiresAt: expDate,
        order: business.featuredSlider?.order ?? 9999,
      };
      applyRibbonProps(business.featuredSlider, promoObj, 'recommended');
    } else if (promoObj.type === 'menu_showcase_logo') {
      business.menuShowcase = {
        ...(business.menuShowcase || {}),
        active: true,
        expiresAt: expDate,
        order: business.menuShowcase?.order ?? 9999,
      };
      applyRibbonProps(business.menuShowcase, promoObj, 'recommended');
    } else if (promoObj.type === 'discover_badge_map') {
      business.featured = true;
      business.discoverBoost = {
        ...(business.discoverBoost || {}),
        active: true,
        expiresAt: expDate,
        order: business.discoverBoost?.order ?? 9999,
        ...(promoObj.ribbonStatus !== undefined ? { status: promoObj.ribbonStatus || 'recommended' } : {}),
        ...(promoObj.badgeLabel !== undefined ? { badgeLabel: promoObj.badgeLabel } : {}),
        ...(promoObj.badgeColor !== undefined ? { badgeColor: promoObj.badgeColor } : {}),
        ...(promoObj.foldColor !== undefined ? { foldColor: promoObj.foldColor } : {}),
      };
    } else if (promoObj.type === 'nearby_map_slider') {
      business.nearbySliderBoost = {
        ...(business.nearbySliderBoost || {}),
        active: true,
        expiresAt: expDate,
        order: business.nearbySliderBoost?.order ?? 9999,
        ...(promoObj.badgeLabel !== undefined ? { badgeLabel: promoObj.badgeLabel } : {}),
      };
    } else if (promoObj.type === 'menu_dish_ad') {
      if (promoObj.targetItemId || promoObj.targetItemName) {
        for (const collection of [business.menu, business.sets]) {
          if (!Array.isArray(collection)) continue;
          collection.forEach((entry: any) => {
            if (String(entry._id) === String(promoObj.targetItemId) || entry.name === promoObj.targetItemName) {
              entry.isPromoted = true;
              entry.isSpecialOffer = true;
              entry.promotedUntil = expDate;
              entry.specialPrice = promoObj.specialPrice !== undefined ? promoObj.specialPrice : undefined;
              entry.promoTagline = promoObj.tagline || undefined;
            }
          });
        }
      }
    }
  };

  for (const item of requestedItems) {
    const days = Math.max(1, Math.min(365, Number(item.durationDays ?? durationDays) || 14));
    const expiresAt = new Date(startsAt);
    expiresAt.setDate(expiresAt.getDate() + days);

    const parsedSpecialPrice =
      item.specialPrice !== undefined && Number(item.specialPrice) > 0
        ? Number(item.specialPrice)
        : undefined;
    const parsedOriginalPrice =
      item.originalPrice !== undefined && Number(item.originalPrice) > 0
        ? Number(item.originalPrice)
        : item.targetItemPrice !== undefined
          ? Number(item.targetItemPrice)
          : undefined;
    const resolvedPrice = parsedSpecialPrice ?? parsedOriginalPrice;

    const newPromo: any = {
      type: item.type,
      title: item.title || item.type,
      targetItemId: item.targetItemId || undefined,
      targetItemName: item.targetItemName || undefined,
      targetItemImage: item.targetItemImage || undefined,
      targetItemPrice: resolvedPrice,
      originalPrice: parsedOriginalPrice,
      specialPrice: parsedSpecialPrice,
      badgeLabel: item.badgeLabel || (item.type === 'menu_dish_ad' ? 'Հատուկ առաջարկ' : undefined),
      ribbonStatus: (item as any).ribbonStatus || undefined,
      badgeColor: (item as any).badgeColor || undefined,
      foldColor: (item as any).foldColor || undefined,
      targetItemType: item.targetItemType || undefined,
      tagline: item.tagline || undefined,
      pricePaid: Number(item.pricePaid) || 0,
      durationDays: days,
      active: true,
      startsAt,
      expiresAt,
      priorityOrder: 9999,
      isPinned: false,
      grantedByAdmin: false,
      impressions: 0,
      clicks: 0,
      status: 'active',
      dismissedNotice: false,
    };

    // Dismiss older expired notices for the same placement & target when renewed
    for (const prev of business.promotions) {
      if (!prev || prev.active) continue;
      if (prev.type !== item.type) continue;
      if (item.type === 'menu_dish_ad' && item.targetItemId) {
        if (String(prev.targetItemId || '') !== String(item.targetItemId)) continue;
      }
      prev.dismissedNotice = true;
    }

    business.promotions.push(newPromo);
    applyActivePromoEffects(newPromo);
  }

  syncBusinessPromotionFlags(business, startsAt);
  await business.save();

  res.status(201).json({
    success: true,
    message: 'Promotion activated successfully',
    data: business,
  });
});

function clearUnusedSectionEffects(business: any, promoObj: any, now: Date): void {
  const stillActive = getActivePromotions(business.promotions, now);

  const stillHasLogoSlider = stillActive.some(
    (p: any) => p.type === 'premium_logo_slider' || p.type === 'vip_package' || p.type === 'hero_banner'
  );
  if (
    !stillHasLogoSlider &&
    (promoObj.type === 'premium_logo_slider' ||
      promoObj.type === 'vip_package' ||
      promoObj.type === 'hero_banner') &&
    business.premiumSlider
  ) {
    business.premiumSlider.active = false;
  }

  const stillHasFeaturedSlider = stillActive.some(
    (p: any) => p.type === 'recommended_restaurant' || p.type === 'vip_package' || p.type === 'hero_banner'
  );
  if (
    !stillHasFeaturedSlider &&
    (promoObj.type === 'recommended_restaurant' ||
      promoObj.type === 'vip_package' ||
      promoObj.type === 'hero_banner') &&
    business.featuredSlider
  ) {
    business.featuredSlider.active = false;
  }

  const stillHasMenuShowcase = stillActive.some((p: any) => p.type === 'menu_showcase_logo');
  if (!stillHasMenuShowcase && promoObj.type === 'menu_showcase_logo' && business.menuShowcase) {
    business.menuShowcase.active = false;
  }

  const stillHasDiscoverBoost = stillActive.some((p: any) => p.type === 'discover_badge_map');
  if (!stillHasDiscoverBoost && promoObj.type === 'discover_badge_map' && business.discoverBoost) {
    business.discoverBoost.active = false;
  }

  const stillHasNearbySliderBoost = stillActive.some((p: any) =>
    ['nearby_map_slider', 'vip_package', 'hero_banner'].includes(p.type)
  );
  if (!stillHasNearbySliderBoost && promoObj.type === 'nearby_map_slider' && business.nearbySliderBoost) {
    business.nearbySliderBoost.active = false;
  }

  if (promoObj.type === 'menu_dish_ad' && (promoObj.targetItemId || promoObj.targetItemName)) {
    clearUnusedMenuItemFlags(business, stillActive, promoObj.targetItemId, promoObj.targetItemName);
  }
}

// @desc    Update individual promotion settings, extend duration, or reactivate
// @route   PATCH /api/businesses/:id/promotions/:promoId
// @access  Private (Owner)
export const updatePromotion = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
  const { id, promoId } = req.params;
  const {
    action = 'save',
    title,
    tagline,
    badgeLabel,
    ribbonStatus,
    badgeColor,
    foldColor,
    targetItemId,
    specialPrice,
    durationDays,
    addDays,
    addedPricePaid,
  } = req.body as {
    action?: 'save' | 'reactivate' | 'extend' | 'pause';
    title?: string;
    tagline?: string;
    badgeLabel?: string;
    ribbonStatus?: string;
    badgeColor?: string;
    foldColor?: string;
    targetItemId?: string;
    specialPrice?: number | string | null;
    durationDays?: number;
    addDays?: number;
    addedPricePaid?: number;
  };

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

  const now = new Date();
  expireStalePromotionsOnDoc(business, now);

  if (!Array.isArray(business.promotions)) {
    business.promotions = [];
  }

  // Handle legacy admin section-only placements that don't have a promotions[] row yet
  let promo: any = business.promotions.find((p: any) => String(p._id) === String(promoId));
  if (!promo && typeof promoId === 'string' && promoId.startsWith('section-')) {
    const sectionMap: Record<string, { key: 'premiumSlider' | 'featuredSlider' | 'menuShowcase' | 'discoverBoost' | 'nearbySliderBoost'; type: string; defaultTitle: string }> = {
      'section-premiumSlider': { key: 'premiumSlider', type: 'premium_logo_slider', defaultTitle: 'Գլխավոր էջի լոգոների սլայդեր' },
      'section-featuredSlider': { key: 'featuredSlider', type: 'recommended_restaurant', defaultTitle: '«Առաջարկվող բիզնեսներ» բաժին և պիտակ' },
      'section-menuShowcase': { key: 'menuShowcase', type: 'menu_showcase_logo', defaultTitle: '«Մենյու և առաջարկներ» բաժնում լոգո և տարբերանշան' },
      'section-discoverBoost': { key: 'discoverBoost', type: 'discover_badge_map', defaultTitle: 'Discover վերևի դիրք և քարտեզի ոսկե պին' },
      'section-nearbySliderBoost': { key: 'nearbySliderBoost', type: 'nearby_map_slider', defaultTitle: 'Քարտեզի «Մոտակայքում» սլայդերի առաջին շարք' },
    };
    const secInfo = sectionMap[promoId];
    const secObj = secInfo ? business[secInfo.key] : null;
    if (secInfo && secObj) {
      const synthesized: any = {
        type: secInfo.type,
        title: (typeof title === 'string' && title.trim()) || secInfo.defaultTitle,
        targetItemName: business.name,
        targetItemImage: business.logo || '',
        targetItemType: 'business',
        badgeLabel: secObj.statusLabel ?? secObj.badgeLabel ?? undefined,
        ribbonStatus: secObj.status && secObj.status !== 'none' ? secObj.status : undefined,
        badgeColor: secObj.badgeColor || undefined,
        foldColor: secObj.foldColor || undefined,
        pricePaid: 0,
        durationDays: 14,
        active: Boolean(secObj.active),
        startsAt: business.updatedAt || now,
        expiresAt: secObj.expiresAt || new Date(now.getTime() + 14 * 86_400_000),
        grantedByAdmin: true,
        impressions: 0,
        clicks: 0,
        status: secObj.active ? 'active' : 'expired',
        dismissedNotice: false,
      };
      business.promotions.push(synthesized);
      promo = business.promotions[business.promotions.length - 1];
    }
  }

  if (!promo) {
    res.status(404).json({ success: false, message: 'Promotion not found' });
    return;
  }

  const prevTargetItemId = promo.targetItemId;
  const prevTargetItemName = promo.targetItemName;

  if (typeof title === 'string') {
    const trimmedTitle = title.trim().slice(0, 120);
    if (trimmedTitle) promo.title = trimmedTitle;
  }

  if (tagline !== undefined) {
    const trimmedTagline = typeof tagline === 'string' ? tagline.trim().slice(0, 160) : '';
    promo.tagline = trimmedTagline || undefined;
  }

  if (badgeLabel !== undefined) {
    const trimmedBadge = typeof badgeLabel === 'string' ? badgeLabel.trim().slice(0, 50) : '';
    promo.badgeLabel = trimmedBadge || undefined;
  }

  if (ribbonStatus !== undefined) {
    promo.ribbonStatus = ribbonStatus ? String(ribbonStatus).trim() : undefined;
  }
  if (badgeColor !== undefined) {
    promo.badgeColor = badgeColor ? String(badgeColor).trim() : undefined;
  }
  if (foldColor !== undefined) {
    promo.foldColor = foldColor ? String(foldColor).trim() : undefined;
  }

  if (promo.type === 'menu_dish_ad') {
    if (specialPrice !== undefined) {
      if (specialPrice === null || specialPrice === '' || Number(specialPrice) <= 0) {
        promo.specialPrice = undefined;
      } else {
        promo.specialPrice = Number(specialPrice);
      }
    }

    if (targetItemId !== undefined) {
      if (!targetItemId) {
        promo.targetItemId = undefined;
        promo.targetItemType = 'business';
        promo.targetItemName = business.name;
        promo.targetItemImage = business.logo || '';
        promo.originalPrice = undefined;
        promo.specialPrice = undefined;
        promo.targetItemPrice = undefined;
      } else {
        const dishes: any[] = Array.isArray(business.menu) ? business.menu : [];
        const sets: any[] = Array.isArray(business.sets) ? business.sets : [];
        const matchedDish = dishes.find((d: any) => String(d._id) === String(targetItemId));
        const matchedSet = !matchedDish
          ? sets.find((s: any) => String(s._id) === String(targetItemId))
          : null;
        const matched = matchedDish || matchedSet;

        if (matched) {
          promo.targetItemId = String(matched._id);
          promo.targetItemName = matched.name;
          promo.targetItemImage = matched.image || business.logo || '';
          promo.originalPrice = Number(matched.price) || 0;
          promo.targetItemType = matchedSet ? 'set' : 'dish';
        } else if (mongoose.Types.ObjectId.isValid(String(targetItemId))) {
          const matchedPackage = await Offer.findOne({
            _id: targetItemId,
            business: business._id,
          }).lean();
          if (matchedPackage) {
            promo.targetItemId = String(matchedPackage._id);
            promo.targetItemName = matchedPackage.packageName;
            promo.targetItemImage = matchedPackage.image || business.logo || '';
            promo.originalPrice =
              matchedPackage.pricingMode === 'per_person'
                ? Number(matchedPackage.pricePerPerson ?? matchedPackage.price ?? 0) || 0
                : Number(matchedPackage.price) || 0;
            promo.targetItemType = 'package';
          }
        }
      }
    }

    promo.targetItemPrice = promo.specialPrice ?? promo.originalPrice ?? promo.targetItemPrice;
  }

  const parsedAddedPrice = Number(addedPricePaid);
  const safeAddedPrice = Number.isFinite(parsedAddedPrice) && parsedAddedPrice > 0 ? parsedAddedPrice : 0;

  if (action === 'pause') {
    promo.active = false;
    promo.status = 'cancelled';
    promo.cancelledAt = now;
    clearUnusedSectionEffects(business, promo, now);
  } else if (action === 'reactivate') {
    const days = Math.max(1, Math.min(365, Math.round(Number(durationDays) || Number(promo.durationDays) || 14)));
    const newExpires = new Date(now);
    newExpires.setDate(newExpires.getDate() + days);

    promo.active = true;
    promo.status = 'active';
    promo.dismissedNotice = false;
    promo.expiredAt = undefined;
    promo.cancelledAt = undefined;
    promo.startsAt = now;
    promo.expiresAt = newExpires;
    promo.durationDays = days;
    if (safeAddedPrice > 0) {
      promo.pricePaid = (Number(promo.pricePaid) || 0) + safeAddedPrice;
    }

    // Dismiss other older inactive notices for the same placement & target
    for (const prev of business.promotions) {
      if (!prev || String(prev._id) === String(promo._id) || prev.active) continue;
      if (prev.type !== promo.type) continue;
      if (promo.type === 'menu_dish_ad' && promo.targetItemId && String(prev.targetItemId || '') !== String(promo.targetItemId)) {
        continue;
      }
      prev.dismissedNotice = true;
    }
  } else if (action === 'extend' && Number(addDays) > 0) {
    const daysToAdd = Math.max(1, Math.min(365, Math.round(Number(addDays))));
    const baseMs =
      promo.expiresAt && new Date(promo.expiresAt).getTime() > now.getTime()
        ? new Date(promo.expiresAt).getTime()
        : now.getTime();
    const newExpires = new Date(baseMs);
    newExpires.setDate(newExpires.getDate() + daysToAdd);

    promo.expiresAt = newExpires;
    promo.durationDays = (Number(promo.durationDays) || 0) + daysToAdd;
    promo.active = true;
    promo.status = 'active';
    promo.dismissedNotice = false;
    promo.expiredAt = undefined;
    promo.cancelledAt = undefined;
    if (safeAddedPrice > 0) {
      promo.pricePaid = (Number(promo.pricePaid) || 0) + safeAddedPrice;
    }
  }

  // Re-sync live placement targets if this promo is currently active
  const isPromoCurrentlyActive = Boolean(
    promo.active && (!promo.expiresAt || new Date(promo.expiresAt).getTime() > now.getTime())
  );

  if (isPromoCurrentlyActive) {
    const expDate = promo.expiresAt;
    const stillActive = getActivePromotions(business.promotions, now);

    const maxSectionExpiry = (types: string[]) => {
      const timestamps = stillActive
        .filter((p: any) => types.includes(p.type) && p.expiresAt)
        .map((p: any) => new Date(p.expiresAt).getTime());
      if (expDate) timestamps.push(new Date(expDate).getTime());
      return timestamps.length > 0 ? new Date(Math.max(...timestamps)) : expDate;
    };

    const syncRibbonToSection = (sec: any, fallbackStatus: string) => {
      if (ribbonStatus !== undefined) {
        sec.status = promo.ribbonStatus || fallbackStatus;
      } else if (promo.ribbonStatus) {
        sec.status = promo.ribbonStatus;
      } else if (!sec.status || sec.status === 'none') {
        sec.status = fallbackStatus;
      }
      if (badgeLabel !== undefined) {
        sec.statusLabel = promo.badgeLabel || '';
      } else if (promo.badgeLabel !== undefined) {
        sec.statusLabel = promo.badgeLabel;
      }
      if (badgeColor !== undefined) {
        sec.badgeColor = promo.badgeColor || '';
      } else if (promo.badgeColor) {
        sec.badgeColor = promo.badgeColor;
      }
      if (foldColor !== undefined) {
        sec.foldColor = promo.foldColor || '';
      } else if (promo.foldColor) {
        sec.foldColor = promo.foldColor;
      }
    };

    if (promo.type === 'vip_package' || promo.type === 'hero_banner') {
      const sharedExp = maxSectionExpiry(['recommended_restaurant', 'vip_package', 'hero_banner']);
      business.featured = true;
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: true,
        expiresAt: sharedExp,
        order: business.featuredSlider?.order ?? 9999,
      };
      syncRibbonToSection(business.featuredSlider, 'recommended');

      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: true,
        expiresAt: maxSectionExpiry(['premium_logo_slider', 'vip_package', 'hero_banner']),
        order: business.premiumSlider?.order ?? 9999,
      };
    } else if (promo.type === 'premium_logo_slider') {
      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: true,
        expiresAt: maxSectionExpiry(['premium_logo_slider', 'vip_package', 'hero_banner']),
        order: business.premiumSlider?.order ?? 9999,
      };
    } else if (promo.type === 'recommended_restaurant') {
      business.featured = true;
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: true,
        expiresAt: maxSectionExpiry(['recommended_restaurant', 'vip_package', 'hero_banner']),
        order: business.featuredSlider?.order ?? 9999,
      };
      syncRibbonToSection(business.featuredSlider, 'recommended');
    } else if (promo.type === 'menu_showcase_logo') {
      business.menuShowcase = {
        ...(business.menuShowcase || {}),
        active: true,
        expiresAt: maxSectionExpiry(['menu_showcase_logo', 'vip_package', 'hero_banner']),
        order: business.menuShowcase?.order ?? 9999,
      };
      syncRibbonToSection(business.menuShowcase, 'recommended');
    } else if (promo.type === 'discover_badge_map') {
      business.featured = true;
      business.discoverBoost = {
        ...(business.discoverBoost || {}),
        active: true,
        expiresAt: maxSectionExpiry(['discover_badge_map', 'vip_package', 'hero_banner']),
        order: business.discoverBoost?.order ?? 9999,
      };
      if (ribbonStatus !== undefined) {
        business.discoverBoost.status = promo.ribbonStatus || 'recommended';
      } else if (promo.ribbonStatus) {
        business.discoverBoost.status = promo.ribbonStatus;
      }
      if (badgeLabel !== undefined) {
        business.discoverBoost.badgeLabel = promo.badgeLabel || '';
      } else if (promo.badgeLabel !== undefined) {
        business.discoverBoost.badgeLabel = promo.badgeLabel;
      }
      if (badgeColor !== undefined) {
        business.discoverBoost.badgeColor = promo.badgeColor || '';
      } else if (promo.badgeColor) {
        business.discoverBoost.badgeColor = promo.badgeColor;
      }
      if (foldColor !== undefined) {
        business.discoverBoost.foldColor = promo.foldColor || '';
      } else if (promo.foldColor) {
        business.discoverBoost.foldColor = promo.foldColor;
      }
    } else if (promo.type === 'nearby_map_slider') {
      business.nearbySliderBoost = {
        ...(business.nearbySliderBoost || {}),
        active: true,
        expiresAt: maxSectionExpiry(['nearby_map_slider', 'vip_package', 'hero_banner']),
        order: business.nearbySliderBoost?.order ?? 9999,
      };
      if (badgeLabel !== undefined) {
        business.nearbySliderBoost.badgeLabel = promo.badgeLabel || '';
      } else if (promo.badgeLabel !== undefined) {
        business.nearbySliderBoost.badgeLabel = promo.badgeLabel;
      }
    } else if (promo.type === 'menu_dish_ad') {
      if (
        (prevTargetItemId && String(prevTargetItemId) !== String(promo.targetItemId || '')) ||
        (prevTargetItemName && prevTargetItemName !== promo.targetItemName)
      ) {
        clearUnusedMenuItemFlags(business, stillActive, prevTargetItemId, prevTargetItemName);
      }

      if (promo.targetItemId || promo.targetItemName) {
        for (const collection of [business.menu, business.sets]) {
          if (!Array.isArray(collection)) continue;
          collection.forEach((entry: any) => {
            if (
              (promo.targetItemId && String(entry._id) === String(promo.targetItemId)) ||
              (!promo.targetItemId && promo.targetItemName && entry.name === promo.targetItemName)
            ) {
              entry.isPromoted = true;
              entry.isSpecialOffer = true;
              entry.promotedUntil = expDate;
              entry.specialPrice = promo.specialPrice !== undefined ? promo.specialPrice : undefined;
              entry.promoTagline = promo.tagline || undefined;
            }
          });
        }
      }
    }
  } else if (promo.type === 'menu_dish_ad') {
    const stillActive = getActivePromotions(business.promotions, now);
    if (prevTargetItemId || prevTargetItemName) {
      clearUnusedMenuItemFlags(business, stillActive, prevTargetItemId, prevTargetItemName);
    }
  }

  expireStalePromotionsOnDoc(business, now);
  business.markModified('promotions');
  business.markModified('menu');
  business.markModified('sets');
  await business.save();

  res.status(200).json({
    success: true,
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

  const now = new Date();
  let deactivatedPromo: any = null;
  business.promotions = (business.promotions || []).map((p: any) => {
    if (String(p._id) === String(promoId)) {
      const alreadyExpired =
        !p.active ||
        (p.expiresAt && new Date(p.expiresAt).getTime() <= now.getTime());
      p.active = false;
      if (alreadyExpired) {
        p.status = 'expired';
        p.expiredAt = p.expiredAt || new Date(p.expiresAt || now);
        p.dismissedNotice = true;
      } else {
        p.status = 'cancelled';
        p.cancelledAt = now;
      }
      deactivatedPromo = p;
    }
    return p;
  });

  if (deactivatedPromo) {
    clearUnusedSectionEffects(business, deactivatedPromo, now);
  }

  expireStalePromotionsOnDoc(business, now);
  business.markModified('promotions');
  await business.save();

  res.status(200).json({
    success: true,
    data: business,
  });
});

// @desc    Dismiss an expired promotion notification from dashboard ads view
// @route   PATCH /api/businesses/:id/promotions/:promoId/dismiss
// @access  Private (Owner)
export const dismissPromotionNotice = asyncHandler(async (req: Request & { user?: any }, res: Response): Promise<void> => {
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

  const now = new Date();
  expireStalePromotionsOnDoc(business, now);

  if (Array.isArray(business.promotions)) {
    for (const p of business.promotions) {
      if (!p) continue;
      if (promoId === 'all-expired') {
        if (!p.active) p.dismissedNotice = true;
      } else if (String(p._id) === String(promoId)) {
        p.dismissedNotice = true;
      }
    }
  }

  business.markModified('promotions');
  await business.save();

  res.status(200).json({
    success: true,
    data: business,
  });
});

// @desc    Track ad impressions and clicks for active promotions
// @route   POST /api/businesses/promotions/track
// @access  Public
export const trackPromotionEvents = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const { event, items } = req.body as {
    event?: 'impression' | 'click';
    items?: Array<{
      businessId?: string;
      type?: string;
      targetItemId?: string;
      targetItemName?: string;
    }>;
  };

  if (event !== 'impression' && event !== 'click') {
    res.status(400).json({ success: false, message: 'Invalid tracking event' });
    return;
  }

  const rawItems = Array.isArray(items) ? items.slice(0, 25) : [];
  if (rawItems.length === 0) {
    res.status(200).json({ success: true, tracked: 0 });
    return;
  }

  const compatibleTypesMap: Record<string, string[]> = {
    premium_logo_slider: ['premium_logo_slider', 'vip_package', 'hero_banner'],
    recommended_restaurant: ['recommended_restaurant', 'vip_package', 'hero_banner'],
    menu_showcase_logo: ['menu_showcase_logo', 'vip_package', 'hero_banner'],
    discover_badge_map: ['discover_badge_map', 'vip_package', 'hero_banner'],
    nearby_map_slider: ['nearby_map_slider', 'vip_package', 'hero_banner'],
    menu_dish_ad: ['menu_dish_ad', 'vip_package'],
  };

  const now = new Date();
  const incField = event === 'click' ? 'promotions.$[p].clicks' : 'promotions.$[p].impressions';
  const bulkOps: any[] = [];

  for (const item of rawItems) {
    if (!item?.businessId || !mongoose.Types.ObjectId.isValid(item.businessId)) continue;

    const promoFilter: Record<string, any> = {
      'p.active': true,
      $or: [
        { 'p.expiresAt': { $gt: now } },
        { 'p.expiresAt': { $exists: false } },
        { 'p.expiresAt': null },
      ],
    };

    if (item.type && compatibleTypesMap[item.type]) {
      promoFilter['p.type'] = { $in: compatibleTypesMap[item.type] };
    }

    if (item.targetItemId || item.targetItemName) {
      const targetOr: any[] = [];
      if (item.targetItemId) {
        targetOr.push({ 'p.targetItemId': String(item.targetItemId) });
      }
      if (item.targetItemName) {
        targetOr.push({ 'p.targetItemName': String(item.targetItemName) });
      }
      promoFilter.$and = [{ $or: targetOr }];
    }

    bulkOps.push({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(item.businessId) },
        update: { $inc: { [incField]: 1 } },
        arrayFilters: [promoFilter],
      },
    });
  }

  if (bulkOps.length > 0) {
    await Business.bulkWrite(bulkOps, { ordered: false }).catch((err) => {
      console.warn('[trackPromotionEvents] non-fatal write notice:', err?.message || err);
    });
  }

  res.status(200).json({ success: true, tracked: bulkOps.length });
});
