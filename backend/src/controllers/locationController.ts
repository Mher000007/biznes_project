import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { getAllLocations } from '../utils/locationValidator.js';
import ExternalPlace from '../models/ExternalPlace.js';
import Business from '../models/Business.js';
import { extractExternalContacts, normalizePlaceSearchName } from '../utils/externalPlaceHelper.js';
import { ensureExternalPlacesSeeded } from '../scripts/syncArmeniaHoreca.js';

export const getLocations = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  res.status(200).json({
    success: true,
    data: getAllLocations(),
  });
});

export const getHorecaPlaces = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  await ensureExternalPlacesSeeded();

  const minLat = parseFloat(req.query.minLat as string);
  const maxLat = parseFloat(req.query.maxLat as string);
  const minLng = parseFloat(req.query.minLng as string);
  const maxLng = parseFloat(req.query.maxLng as string);
  const lat = parseFloat((req.query.lat as string) || '40.1811');
  const lng = parseFloat((req.query.lng as string) || '44.5136');
  const radius = Math.min(50000, Math.max(500, parseFloat((req.query.radius as string) || '5000')));
  const zoom = parseInt((req.query.zoom as string) || '13', 10);
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  const excludedMapCategories = ['hotel', 'guest_house'];
  if (category && excludedMapCategories.includes(category)) {
    res.status(200).json({ success: true, places: [] });
    return;
  }

  const filter: Record<string, any> = {
    status: 'unclaimed',
    category: { $nin: excludedMapCategories },
    subCategoryLabel: { $nin: ['Hotel', 'Guest House'] },
  };

  if (
    Number.isFinite(minLat) &&
    Number.isFinite(maxLat) &&
    Number.isFinite(minLng) &&
    Number.isFinite(maxLng)
  ) {
    filter.lat = { $gte: minLat, $lte: maxLat };
    filter.lng = { $gte: minLng, $lte: maxLng };
  } else if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const latDelta = radius / 111000;
    const lngDelta = radius / (111000 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    filter.lat = { $gte: lat - latDelta, $lte: lat + latDelta };
    filter.lng = { $gte: lng - lngDelta, $lte: lng + lngDelta };
  }

  if (category && category !== 'all' && category !== 'horeca') {
    filter.category = category;
  }

  if (search) {
    const norm = normalizePlaceSearchName(search);
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedNorm = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      ...(escapedNorm ? [{ normalizedName: { $regex: escapedNorm, $options: 'i' } }] : []),
    ];
  }

  const limit = zoom <= 10 ? 550 : 450;

  const places = await ExternalPlace.find(filter)
    .select('name category subCategoryLabel city address phone website rating reviewCount lat lng openingHours osmTags status')
    .sort({ reviewCount: -1, rating: -1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    places: places.map((p: any) => {
      const contacts = extractExternalContacts(p);
      return {
        id: p._id.toString(),
        externalPlaceId: p._id.toString(),
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        address: contacts.address,
        city: p.city || 'Yerevan',
        phone: contacts.phone,
        website: contacts.website,
        email: contacts.email,
        openingHours: contacts.openingHours,
        cuisine: contacts.cuisine,
        socials: contacts.socials,
        subCategory: p.subCategoryLabel || p.category || 'Restaurant',
        category: p.category || 'restaurant',
        rating: typeof p.rating === 'number' ? p.rating : null,
        reviewCount: typeof p.reviewCount === 'number' ? p.reviewCount : 0,
        isOpen: true,
      };
    }),
  });
});

export const searchHorecaPlaces = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  await ensureExternalPlacesSeeded();

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';

  if (q.length < 2) {
    res.status(200).json({ success: true, results: [] });
    return;
  }

  const normQ = normalizePlaceSearchName(q);
  const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedNormQ = normQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const nameMatchFilter = {
    $or: [
      { name: { $regex: escapedQ, $options: 'i' } },
      ...(escapedNormQ ? [{ normalizedName: { $regex: escapedNormQ, $options: 'i' } }] : []),
    ],
  };

  const extFilter: Record<string, any> = {
    status: { $in: ['unclaimed', 'claimed'] },
    ...nameMatchFilter,
  };
  if (city) {
    extFilter.city = { $regex: city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  }

  const [extMatches, registeredMatches] = await Promise.all([
    ExternalPlace.find(extFilter)
      .select('name category subCategoryLabel city address website lat lng status claimedByBusiness')
      .limit(12)
      .lean(),
    Business.find({
      active: true,
      verified: true,
      name: { $regex: escapedQ, $options: 'i' },
    })
      .select('name slug city address coordinates')
      .limit(6)
      .lean(),
  ]);

  const seenRegisteredBizIds = new Set(registeredMatches.map((b: any) => b._id.toString()));

  const results = [
    ...registeredMatches.map((b: any) => ({
      id: `biz-${b._id.toString()}`,
      name: b.name,
      slug: b.slug,
      city: b.city || 'Yerevan',
      address: b.address || '',
      category: 'HoReCa',
      lat: b.coordinates?.latitude,
      lng: b.coordinates?.longitude,
      alreadyRegistered: true,
      sourceType: 'registered_business',
    })),
    ...extMatches
      .filter((ep: any) => !(ep.claimedByBusiness && seenRegisteredBizIds.has(ep.claimedByBusiness.toString())))
      .map((ep: any) => ({
        id: ep._id.toString(),
        externalPlaceId: ep._id.toString(),
        name: ep.name,
        city: ep.city || 'Yerevan',
        address: ep.address || '',
        website: ep.website || '',
        category: ep.subCategoryLabel || ep.category || 'Restaurant',
        rawCategory: ep.category || 'restaurant',
        lat: ep.lat,
        lng: ep.lng,
        alreadyRegistered: ep.status === 'claimed',
        sourceType: 'external_place',
      })),
  ].slice(0, 14);

  res.status(200).json({
    success: true,
    results,
  });
});
