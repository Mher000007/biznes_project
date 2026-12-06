import { Request, Response } from 'express';
import mongoose from 'mongoose';
import BusinessLocation from '../models/BusinessLocation.js';
import Business from '../models/Business.js';
import Booking from '../models/Booking.js';
import ExternalPlace from '../models/ExternalPlace.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { AuthRequest, tryOptionalAuth } from '../middleware/auth.js';
import { isValidCity } from '../utils/locationValidator.js';
import { normalizePhoneE164, validatePhone } from '../utils/validators.js';

const ALLOWED_LOCATION_FIELDS = [
  'name',
  'description',
  'address',
  'city',
  'coordinates',
  'phone',
  'workingHours',
  'operatingHours',
  'coverImage',
  'images',
  'isPrimary',
  'active',
] as const;

function sanitizeLocationPayload(body: Record<string, any>): Record<string, any> {
  const payload: Record<string, any> = {};
  for (const field of ALLOWED_LOCATION_FIELDS) {
    if (body[field] !== undefined) {
      payload[field] = body[field];
    }
  }
  if (Array.isArray(payload.images)) {
    payload.images = payload.images
      .filter((img: any) => typeof img === 'string' && img.trim().length > 0)
      .slice(0, 10);
    if (!payload.coverImage && payload.images.length > 0) {
      payload.coverImage = payload.images[0];
    }
  }
  return payload;
}

// @desc    Get all locations for a business
// @route   GET /api/businesses/:businessId/locations
// @access  Public (optional auth for inactive/stats visibility)
export const getLocations = asyncHandler(async (req: Request, res: Response) => {
  const { businessId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    res.status(400).json({ success: false, message: 'Invalid business ID' });
    return;
  }

  const includeInactive = req.query.includeInactive === 'true';
  const withStats = req.query.withStats === 'true';

  let isOwnerOrAdmin = false;
  if (includeInactive || withStats) {
    const authUser = await tryOptionalAuth(req);
    if (authUser) {
      if (authUser.role === 'admin') {
        isOwnerOrAdmin = true;
      } else {
        const biz = await Business.findById(businessId).select('owner');
        if (biz && biz.owner.toString() === authUser.id) {
          isOwnerOrAdmin = true;
        }
      }
    }
  }

  const filter: Record<string, any> = { business: businessId };
  if (!(includeInactive && isOwnerOrAdmin)) {
    filter.active = { $ne: false };
  }

  const locations = await BusinessLocation.find(filter)
    .populate('externalPlaceId', 'name address city phone status')
    .populate('requestedExternalPlaceId', 'name address city phone status')
    .sort({ isPrimary: -1, createdAt: 1 })
    .lean();

  let data: any[] = locations;

  if (withStats && isOwnerOrAdmin && locations.length > 0) {
    const bookingCountsRaw = await Booking.aggregate([
      {
        $match: {
          business: new mongoose.Types.ObjectId(businessId),
          locationId: { $exists: true, $ne: null },
        },
      },
      { $group: { _id: '$locationId', count: { $sum: 1 } } },
    ]);
    const bookingMap = new Map<string, number>();
    bookingCountsRaw.forEach((row: any) => {
      if (row._id) bookingMap.set(row._id.toString(), row.count);
    });
    data = locations.map((loc: any) => ({
      ...loc,
      bookingCount: bookingMap.get(loc._id.toString()) || 0,
    }));
  }

  res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
});

// @desc    Add a new location / branch
// @route   POST /api/businesses/:businessId/locations
// @access  Private (Owner or admin)
export const addLocation = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { businessId } = req.params;

  const business = await Business.findById(businessId);
  if (!business) {
    res.status(404).json({ success: false, message: 'Business not found' });
    return;
  }

  if (business.owner.toString() !== req.user?.id && req.user?.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Not authorized to add locations to this business' });
    return;
  }

  const payload = sanitizeLocationPayload(req.body);

  if (payload.city && !isValidCity(payload.city)) {
    res.status(400).json({ success: false, message: `Invalid city/region selected: ${payload.city}` });
    return;
  }

  if (payload.phone !== undefined && payload.phone !== '') {
    if (!validatePhone(String(payload.phone))) {
      res.status(400).json({ success: false, message: 'Please provide a valid phone number' });
      return;
    }
    payload.phone = normalizePhoneE164(String(payload.phone));
  }

  if (payload.isPrimary) {
    await BusinessLocation.updateMany(
      { business: businessId, isPrimary: true },
      { isPrimary: false }
    );
  } else {
    const count = await BusinessLocation.countDocuments({ business: businessId });
    if (count === 0) {
      payload.isPrimary = true;
    }
  }

  const requestedExternalPlaceId =
    req.body.requestedExternalPlaceId && mongoose.Types.ObjectId.isValid(String(req.body.requestedExternalPlaceId))
      ? new mongoose.Types.ObjectId(String(req.body.requestedExternalPlaceId))
      : undefined;

  const isAdmin = req.user?.role === 'admin';
  const branchStatus: 'approved' | 'pending_review' =
    requestedExternalPlaceId && !isAdmin ? 'pending_review' : 'approved';

  const location = await BusinessLocation.create({
    ...payload,
    business: businessId,
    status: branchStatus,
    ...(requestedExternalPlaceId ? { requestedExternalPlaceId } : {}),
    ...(requestedExternalPlaceId && isAdmin ? { externalPlaceId: requestedExternalPlaceId } : {}),
  });

  if (requestedExternalPlaceId && isAdmin) {
    await ExternalPlace.findByIdAndUpdate(requestedExternalPlaceId, {
      $set: {
        status: 'claimed',
        claimedByBusiness: business._id,
        claimedByLocation: location._id,
        updatedAt: new Date(),
      },
    });
  }

  if (location.isPrimary) {
    await Business.findByIdAndUpdate(businessId, {
      address: location.address,
      city: location.city,
      coordinates: location.coordinates,
      ...(location.phone ? { phone: location.phone } : {}),
    });
  }

  res.status(201).json({
    success: true,
    data: location,
  });
});

// @desc    Update a location / branch
// @route   PUT /api/businesses/locations/:id
// @access  Private (Owner or admin)
export const updateLocation = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { id } = req.params;

  let location = await BusinessLocation.findById(id);
  if (!location) {
    res.status(404).json({ success: false, message: 'Location not found' });
    return;
  }

  const business = await Business.findById(location.business);
  if (business?.owner.toString() !== req.user?.id && req.user?.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Not authorized to update this location' });
    return;
  }

  const payload = sanitizeLocationPayload(req.body);
  payload.updatedAt = new Date();

  if (payload.city && !isValidCity(payload.city)) {
    res.status(400).json({ success: false, message: `Invalid city/region selected: ${payload.city}` });
    return;
  }

  if (payload.phone !== undefined && payload.phone !== '') {
    if (!validatePhone(String(payload.phone))) {
      res.status(400).json({ success: false, message: 'Please provide a valid phone number' });
      return;
    }
    payload.phone = normalizePhoneE164(String(payload.phone));
  }

  if (payload.isPrimary && !location.isPrimary) {
    await BusinessLocation.updateMany(
      { business: location.business, isPrimary: true },
      { isPrimary: false }
    );
  }

  if (req.body.requestedExternalPlaceId && mongoose.Types.ObjectId.isValid(String(req.body.requestedExternalPlaceId))) {
    const reqPlaceId = new mongoose.Types.ObjectId(String(req.body.requestedExternalPlaceId));
    payload.requestedExternalPlaceId = reqPlaceId;
    if (req.user?.role !== 'admin') {
      payload.status = 'pending_review';
    }
  }

  location = await BusinessLocation.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  });

  if (location && location.isPrimary) {
    await Business.findByIdAndUpdate(location.business, {
      address: location.address,
      city: location.city,
      coordinates: location.coordinates,
      ...(location.phone ? { phone: location.phone } : {}),
    });
  }

  res.status(200).json({
    success: true,
    data: location,
  });
});

// @desc    Delete a location / branch
// @route   DELETE /api/businesses/locations/:id
// @access  Private (Owner or admin)
export const deleteLocation = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { id } = req.params;

  const location = await BusinessLocation.findById(id);
  if (!location) {
    res.status(404).json({ success: false, message: 'Location not found' });
    return;
  }

  const business = await Business.findById(location.business);
  if (business?.owner.toString() !== req.user?.id && req.user?.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Not authorized to delete this location' });
    return;
  }

  if (location.isPrimary) {
    const otherLocation = await BusinessLocation.findOne({
      business: location.business,
      _id: { $ne: location._id },
    });
    if (otherLocation) {
      otherLocation.isPrimary = true;
      await otherLocation.save();
    }
  }

  // Revert any ExternalPlace claimed specifically by this branch back to unclaimed
  await ExternalPlace.updateMany(
    { claimedByLocation: location._id },
    {
      $set: { status: 'unclaimed', updatedAt: new Date() },
      $unset: { claimedByBusiness: 1, claimedByLocation: 1 },
    }
  );

  await location.deleteOne();

  res.status(200).json({
    success: true,
    data: {},
  });
});
