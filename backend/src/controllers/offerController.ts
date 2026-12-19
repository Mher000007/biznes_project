import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Offer from '../models/Offer.js';
import Business from '../models/Business.js';
import { getActivePromotions } from '../utils/promotionSort.js';

function normalizeFoodItems(raw: any) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && String(item.name || '').trim())
    .map((item, idx) => ({
      id: String(item.id || `food-${idx + 1}`),
      name: String(item.name).trim(),
      category: item.category ? String(item.category).trim() : undefined,
      weight: item.weight ? String(item.weight).trim() : undefined,
      description: item.description ? String(item.description).trim() : undefined,
      image: item.image ? String(item.image) : undefined,
      includedByDefault: item.includedByDefault !== false,
      removable: item.removable !== false,
      maxQty: Math.max(1, Math.min(20, Number(item.maxQty) || 3)),
      priceUnit: item.priceUnit === 'fixed' ? ('fixed' as const) : ('per_person' as const),
      unitPriceDelta: Math.max(0, Number(item.unitPriceDelta) || 0),
    }));
}

function normalizeExtraServices(raw: any) {
  const validKinds = new Set(['photo_video', 'decor', 'music', 'host', 'cake', 'other']);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((svc) => svc && String(svc.name || '').trim())
    .map((svc, idx) => ({
      id: String(svc.id || `svc-${idx + 1}`),
      name: String(svc.name).trim(),
      kind: (validKinds.has(svc.kind) ? svc.kind : 'other') as any,
      description: svc.description ? String(svc.description).trim() : undefined,
      price: Math.max(0, Number(svc.price) || 0),
      pricingType: svc.pricingType === 'per_person' ? ('per_person' as const) : ('fixed' as const),
    }));
}

export const createOffer = async (req: Request & { user?: any }, res: Response) => {
  try {
    const {
      businessId,
      packageName,
      pricingMode,
      pricePerPerson,
      minGuests,
      maxGuests,
      image,
      description,
      foodItems,
      extraServices,
      dishes,
      dishesEn,
      dishesRu,
      pax,
      price,
      inclusions,
      location,
      atmosphere,
      cuisine,
      entertainment,
      amenities,
    } = req.body;

    // Ensure the business belongs to the currently authenticated user
    const business = await Business.findById(businessId);
    if (!business) {
      return res.status(404).json({ success: false, error: 'Business not found' });
    }

    if (req.user?.id && business.owner.toString() !== req.user.id && req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Not authorized to add offers to this business' });
    }

    const safeFoodItems = normalizeFoodItems(foodItems);
    const safeExtraServices = normalizeExtraServices(extraServices);
    const safeSeatPrice = Math.max(0, Number(pricePerPerson) || 0);
    const resolvedPricingMode =
      pricingMode === 'per_person' || (pricingMode !== 'flat_package' && safeSeatPrice > 0)
        ? 'per_person'
        : 'flat_package';
    const safeMinGuests = Math.max(1, Number(minGuests ?? pax) || 10);
    const safeMaxGuests = Math.max(safeMinGuests, Number(maxGuests ?? Math.max(safeMinGuests, 100)) || 250);
    const resolvedDishes = Array.isArray(dishes) && dishes.length > 0
      ? dishes
      : safeFoodItems.map((f) => f.name);
    const resolvedInclusions = Array.isArray(inclusions) && inclusions.length > 0
      ? inclusions
      : safeExtraServices.map((s) => s.name);
    const resolvedPax = Math.max(1, Number(pax) || safeMinGuests);
    const resolvedTotalPrice =
      price !== undefined && price !== null && Number(price) > 0
        ? Math.max(0, Number(price))
        : resolvedPricingMode === 'per_person'
          ? safeSeatPrice * safeMinGuests
          : 0;

    const offer = await Offer.create({
      business: businessId,
      packageName,
      pricingMode: resolvedPricingMode,
      pricePerPerson: safeSeatPrice,
      minGuests: safeMinGuests,
      maxGuests: safeMaxGuests,
      image: image || undefined,
      description: description ? String(description).trim() : undefined,
      foodItems: safeFoodItems,
      extraServices: safeExtraServices,
      dishes: resolvedDishes,
      dishesEn,
      dishesRu,
      pax: resolvedPax,
      price: resolvedTotalPrice,
      inclusions: resolvedInclusions,
      location: location || business.address || business.city || 'Yerevan',
      atmosphere: atmosphere || 'family',
      cuisine: cuisine || undefined,
      entertainment: entertainment || undefined,
      amenities: Array.isArray(amenities) ? amenities : [],
    });

    res.status(201).json({ success: true, data: offer });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const getOffersForBusiness = async (req: Request & { user?: any }, res: Response) => {
  try {
    let { businessId } = req.params;

    if (businessId === 'me') {
      const biz = await Business.findOne({ owner: req.user?.id });
      if (!biz) {
        return res.status(200).json({ success: true, count: 0, data: [] });
      }
      businessId = biz._id.toString();
    } else if (!mongoose.Types.ObjectId.isValid(businessId)) {
      return res.status(200).json({ success: true, count: 0, data: [] });
    }

    const offers = await Offer.find({ business: businessId }).sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: offers.length, data: offers });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const getOfferById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Offer not found' });
    }

    const offer = await Offer.findById(id)
      .populate(
        'business',
        'name slug logo images metadata shortDescription description city address locations rating reviewCount venueSubtype menuCoinsPercent menu sets phone promotions active verified'
      )
      .lean();

    if (!offer) {
      return res.status(404).json({ success: false, error: 'Offer not found' });
    }

    const bizDoc: any = offer.business && typeof offer.business === 'object' ? offer.business : null;
    let activePromo: any = null;
    let sanitizedBusiness: any = bizDoc;

    if (bizDoc) {
      const activePromos = getActivePromotions(bizDoc, new Date());
      const matchedPromo = activePromos.find(
        (p: any) =>
          (p.type === 'menu_dish_ad' || p.type === 'vip_package') &&
          p.targetItemType === 'package' &&
          String(p.targetItemId || '') === String(offer._id)
      );
      if (matchedPromo) {
        activePromo = {
          promoId: String(matchedPromo._id),
          specialPrice: matchedPromo.specialPrice,
          originalPrice: matchedPromo.originalPrice,
          badgeLabel: matchedPromo.badgeLabel,
          tagline: matchedPromo.tagline,
          expiresAt: matchedPromo.expiresAt,
        };
      }
      const { promotions: _omitPromos, ...restBiz } = bizDoc;
      sanitizedBusiness = restBiz;
    }

    res.status(200).json({
      success: true,
      data: {
        ...offer,
        business: sanitizedBusiness,
        activePromo,
      },
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const deleteOffer = async (req: Request & { user?: any }, res: Response) => {
  try {
    const { id } = req.params;
    const offer = await Offer.findById(id);

    if (!offer) {
      return res.status(404).json({ success: false, error: 'Offer not found' });
    }

    const business = await Business.findById(offer.business);
    if (business && req.user?.id && business.owner.toString() !== req.user.id && req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Not authorized to delete this offer' });
    }

    await offer.deleteOne();
    res.status(200).json({ success: true, data: {} });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

export const updateOffer = async (req: Request & { user?: any }, res: Response) => {
  try {
    const { id } = req.params;
    const {
      packageName,
      pricingMode,
      pricePerPerson,
      minGuests,
      maxGuests,
      image,
      description,
      foodItems,
      extraServices,
      dishes,
      dishesEn,
      dishesRu,
      pax,
      price,
      inclusions,
      location,
      atmosphere,
      cuisine,
      entertainment,
      amenities,
    } = req.body;

    const offer = await Offer.findById(id);
    if (!offer) {
      return res.status(404).json({ success: false, error: 'Offer not found' });
    }

    const business = await Business.findById(offer.business);
    if (business && req.user?.id && business.owner.toString() !== req.user.id && req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Not authorized to update this offer' });
    }

    if (packageName !== undefined) offer.packageName = packageName;
    if (pricingMode !== undefined) {
      offer.pricingMode = pricingMode === 'per_person' ? 'per_person' : 'flat_package';
    }
    if (pricePerPerson !== undefined) {
      offer.pricePerPerson = Math.max(0, Number(pricePerPerson) || 0);
      if (pricingMode === undefined && offer.pricePerPerson > 0) {
        offer.pricingMode = 'per_person';
      }
    }
    if (minGuests !== undefined) offer.minGuests = Math.max(1, Number(minGuests) || 1);
    if (maxGuests !== undefined) {
      offer.maxGuests = Math.max(offer.minGuests || 1, Number(maxGuests) || offer.minGuests || 1);
    }
    if (image !== undefined) offer.image = image || undefined;
    if (description !== undefined) offer.description = description ? String(description).trim() : '';

    if (foodItems !== undefined) {
      const safeFoodItems = normalizeFoodItems(foodItems);
      offer.foodItems = safeFoodItems;
      if (dishes === undefined) {
        offer.dishes = safeFoodItems.map((f) => f.name);
      }
    }
    if (extraServices !== undefined) {
      const safeServices = normalizeExtraServices(extraServices);
      offer.extraServices = safeServices;
      if (inclusions === undefined) {
        offer.inclusions = safeServices.map((s) => s.name);
      }
    }

    if (dishes !== undefined) offer.dishes = dishes;
    if (dishesEn !== undefined) offer.dishesEn = dishesEn;
    if (dishesRu !== undefined) offer.dishesRu = dishesRu;
    if (pax !== undefined) offer.pax = Math.max(1, Number(pax) || 1);
    else if (minGuests !== undefined) offer.pax = offer.minGuests || offer.pax;
    if (price !== undefined) offer.price = Math.max(0, Number(price) || 0);
    else if (offer.pricingMode === 'per_person') {
      offer.price = (offer.pricePerPerson || 0) * (offer.minGuests || offer.pax || 1);
    }
    if (inclusions !== undefined) offer.inclusions = inclusions;
    if (location !== undefined) offer.location = location;
    if (atmosphere !== undefined) offer.atmosphere = atmosphere;
    if (cuisine !== undefined) offer.cuisine = cuisine;
    if (entertainment !== undefined) offer.entertainment = entertainment;
    if (amenities !== undefined) offer.amenities = amenities;

    await offer.save();
    res.status(200).json({ success: true, data: offer });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};

/**
 * Public AI Assistant Search Endpoint:
 * Allows AI Assistant / Search clients to query dining offers by pax, price, location, atmosphere, dish names, and keywords.
 */
export const searchOffersForAi = async (req: Request, res: Response) => {
  try {
    const { query, pax, minPrice, maxPrice, atmosphere, cuisine, entertainment, location, businessId, business, limit } = req.query;

    const filter: any = {};

    const targetBiz = businessId || business;
    if (targetBiz) {
      filter.business = targetBiz;
    }

    if (pax) {
      filter.pax = { $gte: Number(pax) };
    }

    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    if (atmosphere) {
      filter.atmosphere = atmosphere;
    }

    if (cuisine) {
      filter.cuisine = cuisine;
    }

    if (entertainment) {
      filter.entertainment = entertainment;
    }

    if (location) {
      filter.location = { $regex: String(location), $options: 'i' };
    }

    if (query) {
      const qStr = String(query).trim();
      filter.$or = [
        { packageName: { $regex: qStr, $options: 'i' } },
        { dishes: { $regex: qStr, $options: 'i' } },
        { dishesEn: { $regex: qStr, $options: 'i' } },
        { dishesRu: { $regex: qStr, $options: 'i' } },
        { inclusions: { $regex: qStr, $options: 'i' } },
        { location: { $regex: qStr, $options: 'i' } },
      ];
    }

    const maxResults = Math.min(Number(limit) || 20, 50);

    const offers = await Offer.find(filter)
      .populate('business', 'name slug logo address phone rating reviewCount')
      .sort({ price: 1 })
      .limit(maxResults);

    // Format rich structured text context for AI model prompts
    const formattedForAi = offers.map(o => ({
      id: o._id,
      packageName: o.packageName,
      pricingMode: o.pricingMode || 'flat_package',
      pricePerPerson: o.pricePerPerson || 0,
      minGuests: o.minGuests || o.pax,
      maxGuests: o.maxGuests || o.pax,
      pax: o.pax,
      priceAmd: o.price,
      location: o.location,
      atmosphere: o.atmosphere,
      dishes: {
        hy: o.dishes,
        en: o.dishesEn || [],
        ru: o.dishesRu || []
      },
      foodItems: o.foodItems || [],
      extraServices: o.extraServices || [],
      inclusions: o.inclusions,
      business: o.business,
      aiPromptContext: `Package: "${o.packageName}" | Business: ${(o.business as any)?.name || 'N/A'} | Pricing: ${o.pricingMode === 'per_person' ? `${o.pricePerPerson} AMD/person (${o.minGuests || o.pax}-${o.maxGuests || o.pax} guests)` : `${o.price} AMD (${o.pax} people)`} | Location: ${o.location} | Atmosphere: ${o.atmosphere} | Dishes: ${o.dishes.join(', ')} | Inclusions: ${o.inclusions.join(', ')}`
    }));

    res.status(200).json({
      success: true,
      count: offers.length,
      data: offers,
      aiStructured: formattedForAi
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
};
