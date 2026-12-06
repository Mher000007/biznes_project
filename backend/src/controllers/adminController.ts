import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Review, { recalculateReviewAggregates } from '../models/Review.js';
import Business from '../models/Business.js';
import BusinessLocation from '../models/BusinessLocation.js';
import ExternalPlace from '../models/ExternalPlace.js';
import Booking from '../models/Booking.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import PromoCode from '../models/PromoCode.js';
import SubscriptionGift from '../models/SubscriptionGift.js';
import AuditLog from '../models/AuditLog.js';
import Notification from '../models/Notification.js';
import SiteSettings from '../models/SiteSettings.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { AuthRequest } from '../middleware/auth.js';
import { sendReportResolutionEmail } from '../utils/emailService.js';
import { haversineDistanceMeters, normalizePlaceSearchName } from '../utils/externalPlaceHelper.js';
import { normalizePhoneE164 } from '../utils/validators.js';

// ─── GET admin aggregate stats ───────────────────────────────────────────────
export const getAdminStats = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const [
        totalBusinesses,
        pendingBusinesses,
        verifiedBusinesses,
        totalBookings,
        confirmedBookings,
        cancelledBookings,
        activeSubscriptions,
        totalUsers,
        totalReviews,
        flaggedReviews,
      ] = await Promise.all([
        Business.countDocuments().catch(() => 0),
        Business.countDocuments({ verified: false }).catch(() => 0),
        Business.countDocuments({ verified: true }).catch(() => 0),
        Booking.countDocuments().catch(() => 0),
        Booking.countDocuments({ status: 'confirmed' }).catch(() => 0),
        Booking.countDocuments({ status: 'cancelled' }).catch(() => 0),
        Subscription.countDocuments({ status: 'active' }).catch(() => 0),
        User.countDocuments({ role: { $ne: 'admin' } }).catch(() => 0),
        Review.countDocuments().catch(() => 0),
        Review.countDocuments({ status: 'reported' }).catch(() => 0),
      ]);

      let totalRevenue = 0;
      try {
        const subRevenue = await Subscription.aggregate([
          { $match: { status: 'active' } },
          { $group: { _id: null, total: { $sum: '$price' } } },
        ]);
        totalRevenue = subRevenue[0]?.total || 0;
      } catch (e) {}

      res.status(200).json({
        success: true,
        data: {
          totalBusinesses,
          pendingBusinesses,
          verifiedBusinesses,
          totalBookings,
          confirmedBookings,
          cancelledBookings,
          activeSubscriptions,
          totalUsers,
          totalReviews,
          flaggedReviews,
          totalRevenue,
        },
      });
    } catch (err) {
      console.error('Error in getAdminStats:', err);
      res.status(200).json({
        success: true,
        data: {
          totalBusinesses: 0,
          pendingBusinesses: 0,
          verifiedBusinesses: 0,
          totalBookings: 0,
          confirmedBookings: 0,
          cancelledBookings: 0,
          activeSubscriptions: 0,
          totalUsers: 0,
          totalReviews: 0,
          flaggedReviews: 0,
          totalRevenue: 0,
        },
      });
    }
  }
);

// ─── GET all businesses ──────────────────────────────────────────────────────
export const getBusinesses = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const [businesses, externalPlaces, allLocations] = await Promise.all([
        Business.find()
          .sort({ createdAt: -1 })
          .populate({ path: 'owner', select: 'name email username phone phoneVerified verified contactEmail' })
          .populate('category', 'name slug')
          .populate('requestedExternalPlaceId', 'name normalizedName address city phone lat lng status category subCategoryLabel')
          .lean(),
        ExternalPlace.find({ status: { $in: ['unclaimed', 'claimed'] } })
          .select('name normalizedName address city phone lat lng status claimedByBusiness claimedByLocation category subCategoryLabel')
          .lean(),
        BusinessLocation.find()
          .select('business name address city phone coordinates rating reviewCount isPrimary active status externalPlaceId requestedExternalPlaceId')
          .populate('externalPlaceId', 'name address city phone status')
          .populate('requestedExternalPlaceId', 'name address city phone status')
          .sort({ isPrimary: -1, createdAt: 1 })
          .lean(),
      ]);

      const annotateCandidate = (ep: any, bizPhone?: string) => {
        const normalizedBizPhone = bizPhone ? normalizePhoneE164(bizPhone) : '';
        const normalizedExtPhone = ep.phone ? normalizePhoneE164(ep.phone) : '';
        let phoneMatchStatus: 'matched' | 'mismatch' | 'unavailable' = 'unavailable';
        if (normalizedBizPhone && normalizedExtPhone) {
          phoneMatchStatus = normalizedBizPhone === normalizedExtPhone ? 'matched' : 'mismatch';
        }
        return {
          _id: ep._id,
          name: ep.name,
          address: ep.address,
          city: ep.city,
          phone: ep.phone,
          lat: ep.lat,
          lng: ep.lng,
          status: ep.status,
          category: ep.subCategoryLabel || ep.category,
          phoneMatchStatus,
        };
      };

      const enriched = (businesses || []).map((b: any) => {
        const bizIdStr = b._id.toString();
        const bizNorm = normalizePlaceSearchName(b.name || '');
        const bLat = Number(b.coordinates?.latitude);
        const bLng = Number(b.coordinates?.longitude);

        const linkedRaw = externalPlaces.find(
          (ep: any) => ep.claimedByBusiness && ep.claimedByBusiness.toString() === bizIdStr
        );

        const candidates: any[] = [];
        const seenIds = new Set<string>();

        if (b.requestedExternalPlaceId && typeof b.requestedExternalPlaceId === 'object') {
          const reqId = b.requestedExternalPlaceId._id.toString();
          seenIds.add(reqId);
          candidates.push(annotateCandidate(b.requestedExternalPlaceId, b.phone));
        }

        for (const ep of externalPlaces) {
          const epId = ep._id.toString();
          if (seenIds.has(epId)) continue;
          if (ep.status === 'claimed' && ep.claimedByBusiness?.toString() !== bizIdStr) continue;

          const nameMatches =
            Boolean(bizNorm) &&
            Boolean(ep.normalizedName) &&
            (ep.normalizedName === bizNorm ||
              (ep.normalizedName.length >= 4 && bizNorm.includes(ep.normalizedName)) ||
              (bizNorm.length >= 4 && ep.normalizedName.includes(bizNorm)));

          const geoMatches =
            Number.isFinite(bLat) &&
            Number.isFinite(bLng) &&
            haversineDistanceMeters(bLat, bLng, ep.lat, ep.lng) <= 450;

          if (nameMatches || geoMatches) {
            seenIds.add(epId);
            candidates.push(annotateCandidate(ep, b.phone));
            if (candidates.length >= 5) break;
          }
        }

        const primaryRef = linkedRaw
          ? annotateCandidate(linkedRaw, b.phone)
          : candidates[0] || null;

        const bizLocations = (allLocations || [])
          .filter((loc: any) => loc.business && loc.business.toString() === bizIdStr)
          .map((loc: any) => {
            const locLat = Number(loc.coordinates?.latitude);
            const locLng = Number(loc.coordinates?.longitude);
            const locCandidates: any[] = [];
            const locSeen = new Set<string>();
            if (loc.requestedExternalPlaceId && typeof loc.requestedExternalPlaceId === 'object') {
              locSeen.add(loc.requestedExternalPlaceId._id.toString());
              locCandidates.push(annotateCandidate(loc.requestedExternalPlaceId, loc.phone || b.phone));
            }
            for (const ep of externalPlaces) {
              const epId = ep._id.toString();
              if (locSeen.has(epId)) continue;
              if (ep.status === 'claimed' && ep.claimedByLocation?.toString() !== loc._id.toString()) continue;
              const geoMatch =
                Number.isFinite(locLat) &&
                Number.isFinite(locLng) &&
                haversineDistanceMeters(locLat, locLng, ep.lat, ep.lng) <= 500;
              if (geoMatch || (bizNorm && ep.normalizedName && ep.normalizedName.includes(bizNorm))) {
                locSeen.add(epId);
                locCandidates.push(annotateCandidate(ep, loc.phone || b.phone));
                if (locCandidates.length >= 5) break;
              }
            }
            return {
              ...loc,
              suggestedExternalPlaces: locCandidates,
            };
          });

        const pendingBranchLinksCount = bizLocations.filter(
          (loc: any) => loc.requestedExternalPlaceId && !loc.externalPlaceId
        ).length;

        return {
          ...b,
          phoneVerified: Boolean(b.phoneVerified || b.owner?.phoneVerified),
          emailVerified: Boolean(b.owner?.verified),
          linkedExternalPlace: linkedRaw ? annotateCandidate(linkedRaw, b.phone) : null,
          suggestedExternalPlaces: candidates,
          locations: bizLocations,
          pendingBranchLinksCount,
          phoneMatchStatus: primaryRef?.phoneMatchStatus || 'unavailable',
          officialMapPhone: primaryRef?.phone || null,
        };
      });

      res.status(200).json({ success: true, data: enriched });
    } catch (err) {
      console.error('Error in getBusinesses:', err);
      res.status(200).json({ success: true, data: [] });
    }
  }
);

// ─── APPROVE a business (+ optional ExternalPlace linking) ────────────────────
export const approveBusiness = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const requestedLinkId = req.body?.externalPlaceId;

    const existing = await Business.findById(id);
    if (!existing) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const linkPlaceId =
      requestedLinkId && mongoose.Types.ObjectId.isValid(String(requestedLinkId))
        ? String(requestedLinkId)
        : existing.requestedExternalPlaceId && mongoose.Types.ObjectId.isValid(String(existing.requestedExternalPlaceId))
        ? String(existing.requestedExternalPlaceId)
        : undefined;

    existing.verified = true;
    existing.active = true;
    existing.onboardingStatus = 'approved';
    if (linkPlaceId) {
      existing.requestedExternalPlaceId = new mongoose.Types.ObjectId(linkPlaceId);
    }
    existing.updatedAt = new Date();
    await existing.save();

    if (linkPlaceId) {
      const primaryLocation = await BusinessLocation.findOne({ business: existing._id }).sort({ isPrimary: -1, createdAt: 1 });
      // Unlink only previous primary/unbranched claim held by this business (never touch other branches)
      await ExternalPlace.updateMany(
        {
          claimedByBusiness: existing._id,
          _id: { $ne: linkPlaceId },
          $or: [
            ...(primaryLocation ? [{ claimedByLocation: primaryLocation._id }] : []),
            { claimedByLocation: { $exists: false } },
            { claimedByLocation: null },
          ],
        },
        { $set: { status: 'unclaimed', updatedAt: new Date() }, $unset: { claimedByBusiness: 1, claimedByLocation: 1 } }
      );
      await ExternalPlace.findByIdAndUpdate(linkPlaceId, {
        $set: {
          status: 'claimed',
          claimedByBusiness: existing._id,
          ...(primaryLocation ? { claimedByLocation: primaryLocation._id } : {}),
          updatedAt: new Date(),
        },
      });

      if (primaryLocation) {
        primaryLocation.externalPlaceId = new mongoose.Types.ObjectId(linkPlaceId);
        primaryLocation.status = 'approved';
        await primaryLocation.save();
      }
    }

    if (req.user?.id) {
      await AuditLog.create({
        action: 'APPROVE_BUSINESS',
        performedBy: req.user.id,
        targetType: 'Business',
        targetId: existing._id,
        details: { linkedExternalPlaceId: linkPlaceId || null },
      });
    }

    res.status(200).json({ success: true, data: existing });
  }
);

// ─── REJECT / SUSPEND a business ────────────────────────────────────────────
export const rejectBusiness = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const business = await Business.findByIdAndUpdate(
      id,
      { verified: false, active: false, onboardingStatus: 'rejected', updatedAt: new Date() },
      { new: true }
    );
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    // Revert any linked ExternalPlace back to unclaimed so map pin stays accurate
    await ExternalPlace.updateMany(
      { claimedByBusiness: business._id },
      { $set: { status: 'unclaimed', updatedAt: new Date() }, $unset: { claimedByBusiness: 1, claimedByLocation: 1 } }
    );

    if (req.user?.id) {
      await AuditLog.create({
        action: 'REJECT_BUSINESS',
        performedBy: req.user.id,
        targetType: 'Business',
        targetId: business._id,
      });
    }

    res.status(200).json({ success: true, data: business });
  }
);

// ─── DELETE a business and all related data ──────────────────────────────────
export const deleteBusiness = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const business = await Business.findById(id);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    await ExternalPlace.updateMany(
      { claimedByBusiness: business._id },
      { $set: { status: 'unclaimed', updatedAt: new Date() }, $unset: { claimedByBusiness: 1, claimedByLocation: 1 } }
    );
    await BusinessLocation.deleteMany({ business: id });
    await Review.deleteMany({ business: id });
    await Booking.deleteMany({ business: id });
    await Subscription.deleteOne({ business: id });
    await Business.findByIdAndDelete(id);

    if (req.user?.id) {
      await AuditLog.create({
        action: 'DELETE_BUSINESS',
        performedBy: req.user.id,
        targetType: 'Business',
        targetId: business._id,
        details: { name: business.name },
      });
    }

    res.status(200).json({ success: true, message: 'Business and all related data deleted' });
  }
);

// ─── MANAGE External Places (search / hide / unhide) ──────────────────────────
export const getExternalPlacesAdmin = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';

    const filter: Record<string, any> = {};
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const norm = normalizePlaceSearchName(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        ...(norm ? [{ normalizedName: { $regex: norm, $options: 'i' } }] : []),
      ];
    }

    const places = await ExternalPlace.find(filter)
      .select('name category subCategoryLabel city address phone lat lng status claimedByBusiness')
      .sort({ status: 1, reviewCount: -1 })
      .limit(60)
      .lean();

    res.status(200).json({ success: true, data: places });
  }
);

export const updateExternalPlaceStatus = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { status } = req.body;
    if (!['unclaimed', 'hidden'].includes(status)) {
      res.status(400).json({ success: false, message: 'Status must be unclaimed or hidden' });
      return;
    }

    const update: Record<string, any> = { $set: { status, updatedAt: new Date() } };
    if (status === 'hidden' || status === 'unclaimed') {
      update.$unset = { claimedByBusiness: 1, claimedByLocation: 1 };
    }

    const place = await ExternalPlace.findByIdAndUpdate(id, update, { new: true });
    if (!place) {
      res.status(404).json({ success: false, message: 'External place not found' });
      return;
    }

    if (req.user?.id) {
      await AuditLog.create({
        action: 'UPDATE_EXTERNAL_PLACE_STATUS',
        performedBy: req.user.id,
        targetType: 'ExternalPlace',
        targetId: place._id,
        details: { status },
      });
    }

    res.status(200).json({ success: true, data: place });
  }
);

// ─── LINK / APPROVE a specific BusinessLocation branch to ExternalPlace ──────
export const linkBranchExternalPlace = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { locationId } = req.params;
    const { externalPlaceId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(locationId)) {
      res.status(400).json({ success: false, message: 'Invalid branch location ID' });
      return;
    }

    const location = await BusinessLocation.findById(locationId);
    if (!location) {
      res.status(404).json({ success: false, message: 'Branch location not found' });
      return;
    }

    // Release any previous ExternalPlace linked specifically to this branch
    await ExternalPlace.updateMany(
      { claimedByLocation: location._id },
      { $set: { status: 'unclaimed', updatedAt: new Date() }, $unset: { claimedByBusiness: 1, claimedByLocation: 1 } }
    );

    if (externalPlaceId && mongoose.Types.ObjectId.isValid(String(externalPlaceId))) {
      const placeObjId = new mongoose.Types.ObjectId(String(externalPlaceId));
      await ExternalPlace.findByIdAndUpdate(placeObjId, {
        $set: {
          status: 'claimed',
          claimedByBusiness: location.business,
          claimedByLocation: location._id,
          updatedAt: new Date(),
        },
      });
      location.externalPlaceId = placeObjId;
      location.requestedExternalPlaceId = undefined;
      location.status = 'approved';
    } else {
      location.externalPlaceId = undefined;
      location.requestedExternalPlaceId = undefined;
      location.status = 'approved';
    }
    location.updatedAt = new Date();
    await location.save();

    if (req.user?.id) {
      await AuditLog.create({
        action: 'LINK_BRANCH_EXTERNAL_PLACE',
        performedBy: req.user.id,
        targetType: 'BusinessLocation',
        targetId: location._id,
        details: { externalPlaceId: externalPlaceId || null, businessId: location.business },
      });
    }

    res.status(200).json({ success: true, data: location });
  }
);

// ─── GET all bookings ────────────────────────────────────────────────────────
export const getBookings = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const bookings = await Booking.find()
      .sort({ createdAt: -1 })
      .populate('business', 'name email slug')
      .lean();
    res.status(200).json({ success: true, data: bookings });
  }
);

// ─── DELETE a booking ────────────────────────────────────────────────────────
export const deleteBooking = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const booking = await Booking.findByIdAndDelete(id);
    if (!booking) {
      res.status(404).json({ success: false, message: 'Booking not found' });
      return;
    }
    res.status(200).json({ success: true, message: 'Booking deleted' });
  }
);

// ─── GET all subscriptions ───────────────────────────────────────────────────
export const getSubscriptions = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const subs = await Subscription.find()
      .sort({ createdAt: -1 })
      .populate('business', 'name email slug')
      .lean();
    res.status(200).json({ success: true, data: subs });
  }
);

// ─── DELETE a subscription ───────────────────────────────────────────────────
export const deleteSubscription = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const sub = await Subscription.findByIdAndDelete(id);
    if (!sub) {
      res.status(404).json({ success: false, message: 'Subscription not found' });
      return;
    }
    res.status(200).json({ success: true, message: 'Subscription deleted' });
  }
);

// ─── GET all reported reviews ────────────────────────────────────────────────
export const getReportedReviews = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const reports = await Review.find({ status: 'reported' })
      .sort({ reportedAt: -1 })
      .populate({
        path: 'business',
        select: 'name email owner',
        populate: { path: 'owner', select: 'name email' },
      })
      .populate('author', 'name email avatar');
    res.status(200).json({ success: true, data: reports });
  }
);

// ─── RESOLVE a reported review ───────────────────────────────────────────────
export const resolveReportedReview = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { reviewId } = req.params;
    const { action, adminReply } = req.body;

    if (!reviewId.match(/^[0-9a-fA-F]{24}$/)) {
      res.status(400).json({ success: false, message: 'Invalid review ID format' });
      return;
    }
    if (!action || !['keep', 'delete'].includes(action)) {
      res.status(400).json({ success: false, message: 'Invalid action' });
      return;
    }
    if (!adminReply || adminReply.trim().length < 5) {
      res.status(400).json({ success: false, message: 'Admin reply must be at least 5 characters' });
      return;
    }

    const review = await Review.findById(reviewId).populate({
      path: 'business',
      populate: { path: 'owner' },
    });
    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found' });
      return;
    }
    if (review.status !== 'reported') {
      res.status(400).json({ success: false, message: 'Review is not in reported state' });
      return;
    }

    const business = review.business as any;
    const ownerEmail = business?.owner?.email || business?.email;

    review.status = action === 'delete' ? 'resolved_deleted' : 'resolved_kept';
    review.adminReply = adminReply.trim();
    await review.save();
    await recalculateReviewAggregates(business?._id || review.business, review.location);

    if (ownerEmail) {
      try {
        await sendReportResolutionEmail(ownerEmail, business?.name || '', review.comment, action, adminReply.trim());
      } catch (err) {
        console.error('Failed to send resolution email:', err);
      }
    }

    res.status(200).json({
      success: true,
      message: `Review ${action === 'delete' ? 'deleted' : 'kept'}`,
      data: review,
    });
  }
);

// ─── GET all users ───────────────────────────────────────────────────────────
export const getUsers = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const users = await User.find()
      .sort({ createdAt: -1 })
      .select('-password')
      .lean();
    res.status(200).json({ success: true, data: users });
  }
);

// ─── DELETE a user ───────────────────────────────────────────────────────────
export const deleteUser = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }
    if (user.role === 'admin') {
      res.status(400).json({ success: false, message: 'Cannot delete admin accounts' });
      return;
    }
    await User.findByIdAndDelete(id);
    res.status(200).json({ success: true, message: 'User deleted' });
  }
);

// ─── GIFT SUBSCRIPTION ────────────────────────────────────────────────────────
export const giftSubscription = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id: businessId } = req.params;
    const { plan, durationValue, durationUnit, reason, actionType } = req.body;

    if (!plan || !['starter', 'standard', 'premium'].includes(plan)) {
      res.status(400).json({ success: false, message: 'Invalid plan selected' });
      return;
    }
    if (!durationValue || isNaN(Number(durationValue)) || Number(durationValue) <= 0) {
      if (durationUnit !== 'permanent') {
        res.status(400).json({ success: false, message: 'Invalid duration value' });
        return;
      }
    }
    if (!durationUnit || !['days', 'months', 'permanent'].includes(durationUnit)) {
      res.status(400).json({ success: false, message: 'Invalid duration unit' });
      return;
    }
    if (!reason || reason.trim().length < 5) {
      res.status(400).json({ success: false, message: 'Please provide a valid reason (min 5 chars)' });
      return;
    }

    const business = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    // Find active subscription
    const existingSub = await Subscription.findOne({ business: businessId });
    const isPaidActive = existingSub && existingSub.plan !== 'starter' && existingSub.status === 'active' && new Date(existingSub.endDate) > new Date();

    const finalActionType = isPaidActive ? actionType : 'create';

    // Calculate dates
    const startDate = finalActionType === 'extend' && existingSub ? new Date(existingSub.endDate) : new Date();
    let endDate = new Date(startDate);

    if (durationUnit === 'permanent') {
      endDate.setFullYear(endDate.getFullYear() + 100); // 100 years
    } else if (durationUnit === 'months') {
      endDate.setMonth(endDate.getMonth() + Number(durationValue));
    } else if (durationUnit === 'days') {
      endDate.setDate(endDate.getDate() + Number(durationValue));
    }

    // Default commission rates based on plan type
    let commissionRate = 7;
    if (plan === 'standard') commissionRate = 2;
    if (plan === 'premium') commissionRate = 0;

    let subscription = existingSub;
    if (subscription) {
      subscription.plan = plan;
      subscription.price = 0; // Gifted has price = 0
      subscription.commissionRate = commissionRate;
      subscription.status = 'active';
      subscription.startDate = finalActionType === 'extend' ? subscription.startDate : startDate;
      subscription.endDate = endDate;
      (subscription as any).isGifted = true;
      (subscription as any).giftReason = reason.trim();
      (subscription as any).promoCode = undefined;
      await subscription.save();
    } else {
      subscription = new Subscription({
        business: businessId,
        plan,
        price: 0,
        commissionRate,
        status: 'active',
        startDate,
        endDate,
        isGifted: true,
        giftReason: reason.trim(),
      } as any);
      await subscription.save();
    }

    // Log the Gift
    const giftLog = new SubscriptionGift({
      business: businessId,
      plan,
      durationValue: durationUnit === 'permanent' ? 99 : Number(durationValue),
      durationUnit,
      startDate,
      endDate,
      reason: reason.trim(),
      giftedBy: req.user?.id,
      actionType: finalActionType,
    });
    await giftLog.save();

    // Log audit action
    const audit = new AuditLog({
      action: 'GIFT_SUBSCRIPTION',
      performedBy: req.user?.id,
      targetType: 'Business',
      targetId: businessId,
      details: {
        plan,
        durationValue,
        durationUnit,
        reason: reason.trim(),
        giftId: giftLog._id,
      },
    });
    await audit.save();

    res.status(200).json({
      success: true,
      message: `Successfully gifted ${plan} plan to ${business.name}`,
      data: subscription,
    });
  }
);

// ─── GET GIFT HISTORY ────────────────────────────────────────────────────────
export const getSubscriptionGifts = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const gifts = await SubscriptionGift.find()
      .sort({ createdAt: -1 })
      .populate('business', 'name email slug')
      .populate('giftedBy', 'name email')
      .lean();

    res.status(200).json({ success: true, data: gifts });
  }
);

// ─── GET ALL PROMO CODES ─────────────────────────────────────────────────────
export const getPromoCodes = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const promos = await PromoCode.find()
      .sort({ createdAt: -1 })
      .populate('restrictedToBusinesses', 'name slug')
      .lean();

    res.status(200).json({ success: true, data: promos });
  }
);

// ─── CREATE PROMO CODE ───────────────────────────────────────────────────────
export const createPromoCode = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const {
      code, plan, discountType, discountValue, durationValue, durationUnit,
      maxUses, startDate, expiryDate, restrictedToBusinesses
    } = req.body;

    if (!code || code.trim().length < 3) {
      res.status(400).json({ success: false, message: 'Promo code must be at least 3 characters' });
      return;
    }

    const uppercaseCode = code.trim().toUpperCase();

    // Check if code already exists
    const existing = await PromoCode.findOne({ code: uppercaseCode });
    if (existing) {
      res.status(400).json({ success: false, message: 'Promo code already exists' });
      return;
    }

    if (!plan || !['starter', 'standard', 'premium'].includes(plan)) {
      res.status(400).json({ success: false, message: 'Invalid target plan' });
      return;
    }

    if (!discountType || !['percent', 'amount', 'free'].includes(discountType)) {
      res.status(400).json({ success: false, message: 'Invalid discount type' });
      return;
    }

    const parsedDiscountValue = discountType === 'free' ? 0 : Number(discountValue);
    if (discountType !== 'free' && (isNaN(parsedDiscountValue) || parsedDiscountValue < 0)) {
      res.status(400).json({ success: false, message: 'Invalid discount value' });
      return;
    }

    const parsedDurationValue = Number(durationValue);
    if (isNaN(parsedDurationValue) || parsedDurationValue <= 0) {
      res.status(400).json({ success: false, message: 'Invalid duration value' });
      return;
    }

    if (!durationUnit || !['days', 'months', 'permanent'].includes(durationUnit)) {
      res.status(400).json({ success: false, message: 'Invalid duration unit' });
      return;
    }

    const promo = new PromoCode({
      code: uppercaseCode,
      plan,
      discountType,
      discountValue: parsedDiscountValue,
      durationValue: parsedDurationValue,
      durationUnit,
      maxUses: maxUses ? Number(maxUses) : null,
      startDate: startDate ? new Date(startDate) : null,
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      restrictedToBusinesses: restrictedToBusinesses || [],
    });

    await promo.save();

    // Log audit action
    const audit = new AuditLog({
      action: 'CREATE_PROMO',
      performedBy: req.user?.id,
      targetType: 'PromoCode',
      targetId: promo._id,
      details: { code: uppercaseCode, plan, discountType },
    });
    await audit.save();

    res.status(201).json({ success: true, message: 'Promo code created successfully', data: promo });
  }
);

// ─── TOGGLE PROMO CODE STATUS ────────────────────────────────────────────────
export const togglePromoCode = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const promo = await PromoCode.findById(id);

    if (!promo) {
      res.status(404).json({ success: false, message: 'Promo code not found' });
      return;
    }

    promo.isActive = !promo.isActive;
    await promo.save();

    // Log audit action
    const audit = new AuditLog({
      action: promo.isActive ? 'ACTIVATE_PROMO' : 'DEACTIVATE_PROMO',
      performedBy: req.user?.id,
      targetType: 'PromoCode',
      targetId: promo._id,
      details: { code: promo.code },
    });
    await audit.save();

    res.status(200).json({ success: true, message: `Promo code ${promo.isActive ? 'activated' : 'deactivated'}`, data: promo });
  }
);

// ─── DELETE PROMO CODE ───────────────────────────────────────────────────────
export const deletePromoCode = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const promo = await PromoCode.findById(id);

    if (!promo) {
      res.status(404).json({ success: false, message: 'Promo code not found' });
      return;
    }

    await PromoCode.findByIdAndDelete(id);

    // Log audit action
    const audit = new AuditLog({
      action: 'DELETE_PROMO',
      performedBy: req.user?.id,
      targetType: 'PromoCode',
      targetId: id as any,
      details: { code: promo.code },
    });
    await audit.save();

    res.status(200).json({ success: true, message: 'Promo code deleted successfully' });
  }
);

// ─── SEND NOTIFICATION ───────────────────────────────────────────────────────
export const sendNotification = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { title, message, userIds } = req.body;

    if (!title || !message || !userIds || !Array.isArray(userIds)) {
      res.status(400).json({ success: false, message: 'Please provide title, message, and userIds array' });
      return;
    }

    const isBroadcast = userIds.includes('all');
    
    const notification = new Notification({
      title,
      message,
      recipients: isBroadcast ? [] : userIds,
      broadcast: isBroadcast,
      readBy: [],
    });

    await notification.save();

    const audit = new AuditLog({
      action: 'SEND_NOTIFICATION',
      performedBy: req.user?.id,
      targetType: 'Notification',
      targetId: notification._id,
      details: { title, broadcast: isBroadcast, recipientCount: isBroadcast ? 'all' : userIds.length },
    });
    await audit.save();

    res.status(201).json({ success: true, message: 'Notification sent successfully', data: notification });
  }
);

// ─── TOP UP USER TREEO COINS ───────────────────────────────────────────────────
export const topUpUserCoins = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { id } = req.params;
    const { amount, action } = req.body;

    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount < 0) {
      res.status(400).json({ success: false, message: 'Please enter a valid positive coin amount' });
      return;
    }

    let currentCoins = user.treeoCoins || 0;
    if (action === 'set') {
      currentCoins = numAmount;
    } else if (action === 'subtract') {
      currentCoins = Math.max(0, currentCoins - numAmount);
    } else {
      // default 'add'
      currentCoins += numAmount;
    }

    user.treeoCoins = currentCoins;
    await user.save();

    // Log audit action
    const audit = new AuditLog({
      action: 'TOP_UP_COINS',
      performedBy: req.user?.id,
      targetType: 'User',
      targetId: user._id,
      details: { amount: numAmount, action, newTotal: currentCoins },
    });
    await audit.save();

    res.status(200).json({
      success: true,
      message: `Successfully updated ${user.name}'s coins to ${currentCoins.toLocaleString()} Coins`,
      data: { userId: user._id, treeoCoins: currentCoins },
    });
  }
);

// ─── GET hero carousel images (public) ───────────────────────────────────────
export const getHeroImages = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const setting = await SiteSettings.findOne({ key: 'heroImages' });
      const images: string[] = setting ? (setting.value as string[]) : [];
      res.status(200).json({ success: true, data: images });
    } catch (err) {
      res.status(200).json({ success: true, data: [] });
    }
  }
);

// ─── UPDATE hero carousel images (admin only) ─────────────────────────────────
export const updateHeroImages = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { images } = req.body;
    if (!Array.isArray(images)) {
      res.status(400).json({ success: false, message: 'images must be an array of URLs' });
      return;
    }
    // Limit to 12 images
    const capped = images.slice(0, 12);
    await SiteSettings.findOneAndUpdate(
      { key: 'heroImages' },
      { key: 'heroImages', value: capped },
      { upsert: true, new: true }
    );
    res.status(200).json({ success: true, data: capped });
  }
);

// @desc    Update premium slider status for a business
// @route   PUT /api/admin/businesses/:id/premium-slider
// @access  Private/Admin
export const updatePremiumSlider = asyncHandler(
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const { id } = req.params;
    const { active, durationInDays } = req.body;

    const business = await Business.findById(id);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    let expiresAt = undefined;
    if (active) {
      expiresAt = new Date();
      if (durationInDays && durationInDays !== -1) {
        expiresAt.setDate(expiresAt.getDate() + durationInDays);
      } else {
        // permanent
        expiresAt.setFullYear(expiresAt.getFullYear() + 100);
      }
    }

    business.premiumSlider = { active, expiresAt };
    await business.save();

    res.status(200).json({ success: true, data: business });
  }
);

// @desc    Reorder premium slider businesses
// @route   PUT /api/admin/businesses/premium-slider/reorder
// @access  Private/Admin
export const reorderPremiumSlider = asyncHandler(
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ success: false, message: 'orderedIds must be an array' });
      return;
    }

    const bulkOps = orderedIds.map((id: string, index: number) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { 'premiumSlider.order': index } }
      }
    }));

    if (bulkOps.length > 0) {
      await Business.bulkWrite(bulkOps);
    }

    res.status(200).json({ success: true });
  }
);

// @desc    Update featured slider for a business
// @route   PUT /api/admin/businesses/:id/featured-slider
// @access  Private/Admin
export const updateFeaturedSlider = asyncHandler(
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const { id } = req.params;
    const { active, durationInDays, status, statusLabel, badgeColor, foldColor } = req.body;

    const business = await Business.findById(id);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    if (!active) {
      business.featuredSlider = {
        active: false,
        expiresAt: undefined,
        order: 0,
        status: 'none',
        statusLabel: '',
        badgeColor: '',
        foldColor: '',
      };
      await business.save();
      res.status(200).json({ success: true, data: business });
      return;
    }

    let expiresAt = business.featuredSlider?.expiresAt;
    if (durationInDays !== undefined || !expiresAt) {
      expiresAt = new Date();
      if (durationInDays && durationInDays !== -1) {
        expiresAt.setDate(expiresAt.getDate() + Number(durationInDays));
      } else {
        // permanent
        expiresAt.setFullYear(expiresAt.getFullYear() + 100);
      }
    }

    business.featuredSlider = {
      active: true,
      expiresAt,
      order: business.featuredSlider?.order ?? 0,
      status: status !== undefined ? status : (business.featuredSlider?.status || 'none'),
      statusLabel: statusLabel !== undefined ? statusLabel : (business.featuredSlider?.statusLabel || ''),
      badgeColor: badgeColor !== undefined ? badgeColor : (business.featuredSlider?.badgeColor || ''),
      foldColor: foldColor !== undefined ? foldColor : (business.featuredSlider?.foldColor || ''),
    };
    await business.save();

    res.status(200).json({ success: true, data: business });
  }
);

// @desc    Reorder featured slider businesses
// @route   PUT /api/admin/businesses/featured-slider/reorder
// @access  Private/Admin
export const reorderFeaturedSlider = asyncHandler(
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ success: false, message: 'orderedIds must be an array' });
      return;
    }

    const bulkOps = orderedIds.map((id: string, index: number) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { 'featuredSlider.order': index } }
      }
    }));

    if (bulkOps.length > 0) {
      await Business.bulkWrite(bulkOps);
    }

    res.status(200).json({ success: true });
  }
);
