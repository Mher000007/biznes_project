import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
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
import { sendEmail } from '../utils/sendEmail.js';
import { isSmsGatewayConfigured, sendCampaignSms } from '../utils/smsService.js';
import { haversineDistanceMeters, normalizePlaceSearchName } from '../utils/externalPlaceHelper.js';
import { normalizePhoneE164 } from '../utils/validators.js';
import {
  syncBusinessPromotionFlags,
  clearUnusedMenuItemFlags,
  getActivePromotions,
} from '../utils/promotionSort.js';
import { runPromotionExpiryMaintenance } from '../utils/accountLifecycleJob.js';
import {
  resolveBusinessBilling,
  computeBookingCommissionSplit,
} from './adminOverviewController.js';
import { getActorAttribution, logAdminAudit } from './staffController.js';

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

      if (req.user?.role === 'staff') {
        res.status(200).json({
          success: true,
          data: {
            totalBusinesses,
            pendingBusinesses,
            verifiedBusinesses,
            totalBookings,
            confirmedBookings,
            cancelledBookings,
            totalReviews,
            flaggedReviews,
          },
        });
        return;
      }

      let subscriptionRevenue = 0;
      let totalCommissions = 0;
      let expectedCommissions = 0;
      let totalAdRevenue = 0;
      try {
        const [allSubs, allBookings, allBusinesses] = await Promise.all([
          Subscription.find().select('business plan price commissionRate status isGifted').lean(),
          Booking.find().select('business totalPrice paidAmount paymentStatus status').lean(),
          Business.find().select('promotions.pricePaid promotions.grantedByAdmin').lean(),
        ]);

        const subMap = new Map<string, any>();
        for (const s of allSubs) {
          subMap.set(String(s.business), s);
          if (s.status !== 'cancelled' && !s.isGifted && Number(s.price) > 0) {
            subscriptionRevenue += Number(s.price);
          }
        }

        for (const bk of allBookings) {
          const { commissionRate } = resolveBusinessBilling(subMap.get(String(bk.business)));
          const split = computeBookingCommissionSplit(bk, commissionRate);
          totalCommissions += split.realizedCommission;
          expectedCommissions += split.expectedCommission;
        }

        for (const biz of allBusinesses) {
          const promos: any[] = Array.isArray((biz as any).promotions) ? (biz as any).promotions : [];
          for (const p of promos) {
            if (!p?.grantedByAdmin && Number(p?.pricePaid) > 0) {
              totalAdRevenue += Number(p.pricePaid);
            }
          }
        }
      } catch (e) { }

      const totalRevenue = subscriptionRevenue + totalCommissions + totalAdRevenue;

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
          subscriptionRevenue,
          totalCommissions,
          expectedCommissions,
          totalAdRevenue,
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
      await runPromotionExpiryMaintenance();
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

    const actorIsAdmin = req.user?.role === 'admin';
    existing.verified = true;
    existing.active = true;
    existing.onboardingStatus = 'approved';
    existing.approvedByRole = actorIsAdmin ? 'admin' : 'staff';
    existing.approvedByName = req.user?.name || (actorIsAdmin ? 'Հիմնական Ադմին' : 'Աշխատակից');
    if (actorIsAdmin) {
      existing.ownerActivatedAt = new Date();
      existing.ownerActivatedByName = existing.approvedByName;
    }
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

    await logAdminAudit(req, {
      action: 'APPROVE_BUSINESS',
      category: 'business',
      targetType: 'Business',
      targetId: existing._id,
      targetName: existing.name,
      summary: `Հաստատվեց «${existing.name}» բիզնեսը${linkPlaceId ? ' (քարտեզի կապումով)' : ''}`,
      details: { linkedExternalPlaceId: linkPlaceId || null },
    });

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

    await logAdminAudit(req, {
      action: 'REJECT_BUSINESS',
      category: 'business',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: `Կասեցվեց «${business.name}» բիզնեսը`,
    });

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

    await logAdminAudit(req, {
      action: 'DELETE_BUSINESS',
      category: 'business',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: `Հեռացվեց «${business.name}» բիզնեսը և դրա տվյալները`,
      details: { name: business.name },
    });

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

    await logAdminAudit(req, {
      action: 'UPDATE_EXTERNAL_PLACE_STATUS',
      category: 'business',
      targetType: 'ExternalPlace',
      targetId: place._id,
      targetName: place.name,
      summary: `Քարտեզի «${place.name}» կետի կարգավիճակը փոխվեց (${status === 'hidden' ? 'թաքցված' : 'չկապված'})`,
      details: { status },
    });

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

    await logAdminAudit(req, {
      action: 'LINK_BRANCH_EXTERNAL_PLACE',
      category: 'business',
      targetType: 'BusinessLocation',
      targetId: location._id,
      targetName: location.name,
      summary: `Թարմացվեց մասնաճյուղ «${location.name}»-ի քարտեզի կապումը`,
      details: { externalPlaceId: externalPlaceId || null, businessId: location.business },
    });

    res.status(200).json({ success: true, data: location });
  }
);

// ─── GET all bookings ────────────────────────────────────────────────────────
export const getBookings = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const [bookings, subs] = await Promise.all([
      Booking.find()
        .sort({ createdAt: -1 })
        .populate('business', 'name email slug')
        .lean(),
      Subscription.find().select('business plan commissionRate status').lean(),
    ]);
    const subMap = new Map<string, any>();
    for (const s of subs) {
      subMap.set(String(s.business), s);
    }
    const isStaff = req.user?.role === 'staff';
    const enriched = bookings.map((bk: any) => {
      if (isStaff) {
        return bk;
      }
      const bizId = String(bk.business?._id || bk.business || '');
      const { plan, commissionRate } = resolveBusinessBilling(subMap.get(bizId));
      const split = computeBookingCommissionSplit(bk, commissionRate);
      return {
        ...bk,
        businessPlan: plan,
        commissionRate,
        commissionEarned: split.realizedCommission,
        commissionExpected: split.expectedCommission,
      };
    });
    res.status(200).json({ success: true, data: enriched });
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
    await logAdminAudit(req, {
      action: 'DELETE_BOOKING',
      category: 'booking',
      targetType: 'Booking',
      targetId: booking._id,
      targetName: `${booking.customerName || 'Հաճախորդ'} (${booking.serviceName || 'Ամրագրում'})`,
      summary: `Ջնջվեց ամրագրումը՝ ${booking.customerName || ''} (${booking.serviceName || ''})`,
    });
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
    await logAdminAudit(req, {
      action: 'DELETE_SUBSCRIPTION',
      category: 'subscription',
      targetType: 'Subscription',
      targetId: sub._id,
      summary: `Հեռացվեց բաժանորդագրությունը (${sub.plan})`,
    });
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

    await logAdminAudit(req, {
      action: action === 'delete' ? 'RESOLVE_REVIEW_DELETE' : 'RESOLVE_REVIEW_KEEP',
      category: 'review',
      targetType: 'Review',
      targetId: review._id,
      targetName: business?.name || 'Կարծիք',
      summary: `${action === 'delete' ? 'Հեռացվեց' : 'Պահպանվեց'} «${business?.name || ''}» բիզնեսի բողոքված կարծիքը`,
      details: { action, replyPreview: adminReply.trim().slice(0, 120) },
    });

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
    await logAdminAudit(req, {
      action: 'DELETE_USER',
      category: 'user',
      targetType: 'User',
      targetId: user._id,
      targetName: user.name,
      summary: `Հեռացվեց օգտատեր «${user.name}» (${user.email})`,
      details: { role: user.role, email: user.email },
    });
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

    if (req.user?.role === 'admin') {
      business.ownerActivatedAt = new Date();
      business.ownerActivatedByName = req.user.name || 'Հիմնական Ադմին';
      await business.save();
    }

    // Log audit action
    await logAdminAudit(req, {
      action: 'GIFT_SUBSCRIPTION',
      category: 'subscription',
      targetType: 'Business',
      targetId: businessId,
      targetName: business.name,
      summary: `Նվիրաբերվեց «${plan}» պլան «${business.name}» բիզնեսին`,
      details: {
        plan,
        durationValue,
        durationUnit,
        reason: reason.trim(),
        giftId: giftLog._id,
      },
    });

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

    await logAdminAudit(req, {
      action: 'CREATE_PROMO',
      category: 'promo',
      targetType: 'PromoCode',
      targetId: promo._id,
      targetName: uppercaseCode,
      summary: `Ստեղծվեց պրոմո կոդ «${uppercaseCode}» (${plan})`,
      details: { code: uppercaseCode, plan, discountType },
    });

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

    await logAdminAudit(req, {
      action: promo.isActive ? 'ACTIVATE_PROMO' : 'DEACTIVATE_PROMO',
      category: 'promo',
      targetType: 'PromoCode',
      targetId: promo._id,
      targetName: promo.code,
      summary: `${promo.isActive ? 'Ակտիվացվեց' : 'Անջատվեց'} պրոմո կոդ «${promo.code}»-ը`,
      details: { code: promo.code },
    });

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

    await logAdminAudit(req, {
      action: 'DELETE_PROMO',
      category: 'promo',
      targetType: 'PromoCode',
      targetId: id as any,
      targetName: promo.code,
      summary: `Ջնջվեց պրոմո կոդ «${promo.code}»-ը`,
      details: { code: promo.code },
    });

    res.status(200).json({ success: true, message: 'Promo code deleted successfully' });
  }
);

// ─── SEND NOTIFICATION & TREEO CUSTOMER SMS/EMAIL CAMPAIGN ──────────────────
export const sendNotification = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const {
      title,
      message,
      userIds,
      category,
      targetAudience,
      sendInApp = true,
      sendSms = false,
      sendEmail: shouldSendEmail = false,
    } = req.body;

    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';

    if (!cleanTitle || !cleanMessage) {
      res.status(400).json({
        success: false,
        message: 'Խնդրում ենք լրացնել հաղորդագրության վերնագիրը և տեքստը։',
      });
      return;
    }

    const resolvedAudience: 'verified_customers' | 'all' | 'selected' =
      targetAudience === 'verified_customers'
        ? 'verified_customers'
        : targetAudience === 'all' || (Array.isArray(userIds) && userIds.includes('all'))
          ? 'all'
          : 'selected';

    if (
      resolvedAudience === 'selected' &&
      (!Array.isArray(userIds) || userIds.length === 0)
    ) {
      res.status(400).json({
        success: false,
        message: 'Ընտրեք առնվազն մեկ ստացող կամ նշեք «Լիարժեք գրանցված հաճախորդներ»։',
      });
      return;
    }

    if (!sendInApp && !sendSms && !shouldSendEmail) {
      res.status(400).json({
        success: false,
        message: 'Ընտրեք առաքման առնվազն մեկ եղանակ (Հաշիվ, SMS կամ Էլ. փոստ)։',
      });
      return;
    }

    let matchedUsers: any[] = [];
    if (resolvedAudience === 'verified_customers') {
      matchedUsers = await User.find({
        role: 'user',
        verified: true,
        accountStatus: { $nin: ['frozen', 'pending_deletion'] },
      })
        .select('_id name email phone locale')
        .lean();
    } else if (resolvedAudience === 'all') {
      matchedUsers = await User.find({
        accountStatus: { $nin: ['frozen', 'pending_deletion'] },
      })
        .select('_id name email phone locale')
        .lean();
    } else {
      const validIds = (userIds as any[]).filter((id) =>
        mongoose.Types.ObjectId.isValid(String(id))
      );
      matchedUsers =
        validIds.length > 0
          ? await User.find({
              _id: { $in: validIds },
              accountStatus: { $nin: ['frozen', 'pending_deletion'] },
            })
              .select('_id name email phone locale')
              .lean()
          : [];
    }

    const validCategory =
      category === 'news' || category === 'offer' ? category : 'system';

    // Deduplicate customer phone numbers & emails
    const phoneTargetsMap = new Map<string, { phone: string; locale?: 'hy' | 'en' | 'ru' }>();
    const emailTargetsMap = new Map<string, { email: string; name?: string }>();

    for (const u of matchedUsers) {
      const rawPhone = typeof u.phone === 'string' ? u.phone.trim() : '';
      if (rawPhone) {
        const normalized = normalizePhoneE164(rawPhone) || rawPhone;
        if (!phoneTargetsMap.has(normalized)) {
          phoneTargetsMap.set(normalized, {
            phone: normalized,
            locale: u.locale === 'ru' || u.locale === 'en' ? u.locale : 'hy',
          });
        }
      }
      const rawEmail = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
      if (rawEmail && rawEmail.includes('@') && !rawEmail.endsWith('.oauth')) {
        if (!emailTargetsMap.has(rawEmail)) {
          emailTargetsMap.set(rawEmail, { email: rawEmail, name: u.name });
        }
      }
    }

    const phoneTargets = Array.from(phoneTargetsMap.values());
    let smsDelivered = 0;
    let smsMockLogged = 0;
    let smsFailed = 0;

    if (sendSms && phoneTargets.length > 0) {
      const BATCH_SIZE = 10;
      for (let i = 0; i < phoneTargets.length; i += BATCH_SIZE) {
        const batch = phoneTargets.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.allSettled(
          batch.map((t) =>
            sendCampaignSms({
              phone: t.phone,
              title: cleanTitle,
              message: cleanMessage,
              senderName: 'Treeo',
              locale: t.locale || 'hy',
            })
          )
        );
        for (const r of batchResults) {
          if (r.status === 'fulfilled' && r.value?.delivered) {
            if (r.value.mock) smsMockLogged++;
            else smsDelivered++;
          } else {
            smsFailed++;
          }
        }
      }
    }

    let emailsSent = 0;
    if (shouldSendEmail && emailTargetsMap.size > 0) {
      const emailTargets = Array.from(emailTargetsMap.values());
      const BATCH_SIZE = 10;
      for (let i = 0; i < emailTargets.length; i += BATCH_SIZE) {
        const batch = emailTargets.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.allSettled(
          batch.map((t) =>
            sendEmail({
              email: t.email,
              subject: `Treeo՝ ${cleanTitle}`,
              message: `${cleanMessage}\n\nՀարգանքով՝ Treeo թիմ`,
              html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 14px; background: #ffffff;">
                <div style="font-size: 12px; font-weight: 800; color: #10b981; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 8px;">Treeo · ${validCategory === 'offer' ? 'Հատուկ Առաջարկ' : validCategory === 'news' ? 'Նորություն' : 'Ծանուցում'}</div>
                <h2 style="margin: 0 0 12px; font-size: 20px; color: #111827;">${cleanTitle}</h2>
                <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.65; color: #374151; white-space: pre-line;">${cleanMessage}</p>
                <div style="border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 12px; color: #6b7280;">Ուղարկված է <strong>Treeo</strong> ընկերության կողմից</div>
              </div>`,
            })
          )
        );
        for (const r of batchResults) {
          if (r.status === 'fulfilled' && r.value) emailsSent++;
        }
      }
    }

    let notification: any = null;
    if (sendInApp) {
      const isBroadcastAll = resolvedAudience === 'all';
      notification = new Notification({
        title: cleanTitle,
        message: cleanMessage,
        category: validCategory,
        senderLabel: 'Treeo',
        recipients: isBroadcastAll ? [] : matchedUsers.map((u) => u._id),
        broadcast: isBroadcastAll,
        readBy: [],
        channels: {
          inApp: true,
          sms: Boolean(sendSms),
          email: Boolean(shouldSendEmail),
        },
        smsStats: {
          targetedUsers: matchedUsers.length,
          phonesFound: phoneTargets.length,
          deliveredCount: smsDelivered,
          mockCount: smsMockLogged,
          failedCount: smsFailed,
        },
      });
      await notification.save();
    }

    const audienceSummaryLabel =
      resolvedAudience === 'verified_customers'
        ? `լիարժեք գրանցված ${matchedUsers.length} հաճախորդների`
        : resolvedAudience === 'all'
          ? 'բոլոր օգտատերերի'
          : `${matchedUsers.length} ընտրված օգտատերերի`;

    await logAdminAudit(req, {
      action: 'SEND_NOTIFICATION',
      category: 'notification',
      targetType: 'Notification',
      targetId: notification?._id,
      targetName: cleanTitle,
      summary: `Treeo-ի կողմից ուղարկվեց հաղորդագրություն «${cleanTitle}» (${audienceSummaryLabel}, SMS՝ ${smsDelivered + smsMockLogged}/${phoneTargets.length} համար)`,
      details: {
        title: cleanTitle,
        category: validCategory,
        targetAudience: resolvedAudience,
        targetedUsers: matchedUsers.length,
        inAppSent: Boolean(sendInApp),
        phonesFound: phoneTargets.length,
        smsDelivered,
        smsMockLogged,
        smsFailed,
        emailsSent,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Notification campaign processed successfully',
      data: notification,
      deliverySummary: {
        targetAudience: resolvedAudience,
        targetedUsers: matchedUsers.length,
        inAppSent: Boolean(sendInApp),
        phonesFound: phoneTargets.length,
        smsDelivered,
        smsMockLogged,
        smsFailed,
        emailsSent,
        smsGatewayConfigured: isSmsGatewayConfigured(),
      },
    });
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

    await logAdminAudit(req, {
      action: 'TOP_UP_COINS',
      category: 'user',
      targetType: 'User',
      targetId: user._id,
      targetName: user.name,
      summary: `Փոփոխվեցին «${user.name}» օգտատիրոջ միավորները (${action}: ${numAmount}, նորը՝ ${currentCoins})`,
      details: { amount: numAmount, action, newTotal: currentCoins },
    });

    res.status(200).json({
      success: true,
      message: `Successfully updated ${user.name}'s coins to ${currentCoins.toLocaleString()} Coins`,
      data: { userId: user._id, treeoCoins: currentCoins },
    });
  }
);

const __adminFilename = fileURLToPath(import.meta.url);
const __adminDirname = path.dirname(__adminFilename);
const HERO_UPLOAD_DIR = path.resolve(__adminDirname, '../../uploads/hero');
const HERO_UPLOAD_PREFIX = '/api/uploads/hero/';
const HERO_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const HERO_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const HERO_ALLOWED_EXTS = new Set([...HERO_VIDEO_EXTS, ...HERO_IMAGE_EXTS]);

fs.mkdirSync(HERO_UPLOAD_DIR, { recursive: true });

const heroMediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(HERO_UPLOAD_DIR, { recursive: true });
    cb(null, HERO_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const safeExt = HERO_ALLOWED_EXTS.has(rawExt)
      ? rawExt
      : file.mimetype === 'video/webm'
        ? '.webm'
        : file.mimetype === 'video/quicktime'
          ? '.mov'
          : file.mimetype.startsWith('video/')
            ? '.mp4'
            : '.jpg';
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `hero-${uniqueSuffix}${safeExt}`);
  },
});

const heroMediaMulter = multer({
  storage: heroMediaStorage,
  limits: {
    fileSize: 100 * 1024 * 1024, // Up to 100 MB per lossless hero video/media file
    files: 12,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isMimeAllowed =
      file.mimetype.startsWith('video/') ||
      file.mimetype === 'image/jpeg' ||
      file.mimetype === 'image/png' ||
      file.mimetype === 'image/webp';
    if (HERO_ALLOWED_EXTS.has(ext) || isMimeAllowed) {
      cb(null, true);
      return;
    }
    cb(new Error('Unsupported hero media format. Use MP4, WebM, MOV, JPG, PNG, or WebP.'));
  },
});

export const heroMediaUploadMiddleware = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void => {
  heroMediaMulter.array('media', 12)(req as unknown as Request, res, (err: any) => {
    if (!err) {
      next();
      return;
    }
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File size exceeds 100 MB maximum limit.'
        : err.message || 'Hero media upload failed';
    res.status(400).json({ success: false, message });
  });
};

// ─── UPLOAD hero media (videos & high-res images, admin only) ────────────────
export const uploadHeroMedia = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const uploadedFiles = (req.files as Express.Multer.File[]) || [];
    if (uploadedFiles.length === 0) {
      res.status(400).json({ success: false, message: 'No media files uploaded' });
      return;
    }

    const data = uploadedFiles.map((file) => {
      const ext = path.extname(file.filename).toLowerCase();
      const isVideo = HERO_VIDEO_EXTS.has(ext) || file.mimetype.startsWith('video/');
      return {
        url: `${HERO_UPLOAD_PREFIX}${file.filename}`,
        mediaType: isVideo ? 'video' : 'image',
        filename: file.filename,
        size: file.size,
        mimetype: file.mimetype,
      };
    });

    await logAdminAudit(req, {
      action: 'UPLOAD_HERO_MEDIA',
      category: 'hero',
      targetType: 'HeroMedia',
      targetName: `${data.length} մեդիա ֆայլ`,
      summary: `Վերբեռնվեց ${data.length} Hero մեդիա ֆայլ`,
      details: { files: data.map((d) => ({ url: d.url, mediaType: d.mediaType })) },
    });

    res.status(201).json({ success: true, data });
  }
);

// ─── GET hero carousel media (public) ────────────────────────────────────────
export const getHeroImages = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const setting = await SiteSettings.findOne({ key: 'heroImages' });
      const rawImages: string[] = setting ? (setting.value as string[]) : [];
      const images = Array.isArray(rawImages)
        ? rawImages.filter(
            (url) =>
              typeof url === 'string' &&
              url.trim().length > 0 &&
              !url.includes('/images/editorial/')
          )
        : [];
      res.status(200).json({ success: true, data: images });
    } catch (err) {
      res.status(200).json({ success: true, data: [] });
    }
  }
);

// ─── UPDATE hero carousel media (admin only) ──────────────────────────────────
export const updateHeroImages = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { images } = req.body;
    if (!Array.isArray(images)) {
      res.status(400).json({ success: false, message: 'images must be an array of URLs' });
      return;
    }

    const previousSetting = await SiteSettings.findOne({ key: 'heroImages' });
    const previousUrls: string[] = Array.isArray(previousSetting?.value)
      ? (previousSetting!.value as string[])
      : [];

    const capped = images
      .filter(
        (item): item is string =>
          typeof item === 'string' &&
          item.trim().length > 0 &&
          !item.includes('/images/editorial/')
      )
      .map((item) => item.trim())
      .slice(0, 12);

    await SiteSettings.findOneAndUpdate(
      { key: 'heroImages' },
      { key: 'heroImages', value: capped },
      { upsert: true, new: true }
    );

    // Clean up orphaned locally uploaded hero files that were removed from heroImages
    const activeSet = new Set(capped);
    for (const prevUrl of previousUrls) {
      if (
        typeof prevUrl === 'string' &&
        prevUrl.startsWith(HERO_UPLOAD_PREFIX) &&
        !activeSet.has(prevUrl)
      ) {
        const cleanFileName = path.basename(prevUrl.split('?')[0]);
        if (cleanFileName && cleanFileName !== '.' && cleanFileName !== '..') {
          const targetPath = path.join(HERO_UPLOAD_DIR, cleanFileName);
          if (targetPath.startsWith(HERO_UPLOAD_DIR)) {
            fs.promises.unlink(targetPath).catch(() => { });
          }
        }
      }
    }

    await logAdminAudit(req, {
      action: 'UPDATE_HERO_MEDIA',
      category: 'hero',
      targetType: 'HeroMedia',
      targetName: `${capped.length} սլայդ`,
      summary: `Թարմացվեց գլխավոր էջի Hero կառուսելը (${capped.length} տարր)`,
      details: { count: capped.length, items: capped },
    });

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

    let expiresAt: Date | undefined = undefined;
    if (active) {
      expiresAt = new Date();
      if (durationInDays && durationInDays !== -1) {
        expiresAt.setDate(expiresAt.getDate() + Number(durationInDays));
      } else {
        // permanent
        expiresAt.setFullYear(expiresAt.getFullYear() + 100);
      }
    }

    const attr = getActorAttribution(req);
    business.premiumSlider = {
      ...(business.premiumSlider || {}),
      active: Boolean(active),
      expiresAt,
      order: business.premiumSlider?.order ?? 9999,
      isPinned: Boolean(req.body.isPinned ?? (active ? business.premiumSlider?.isPinned : false)),
      pinnedPosition:
        req.body.pinnedPosition !== undefined
          ? Number(req.body.pinnedPosition)
          : active
            ? business.premiumSlider?.pinnedPosition
            : undefined,
      ...(active
        ? { grantedByRole: attr.grantedByRole, grantedByName: attr.grantedByName }
        : {}),
    };
    if (active && attr.isOwnerAdmin) {
      business.ownerActivatedAt = new Date();
      business.ownerActivatedByName = attr.grantedByName;
    }
    syncBusinessPromotionFlags(business);
    await business.save();

    await logAdminAudit(req, {
      action: active ? 'ACTIVATE_PREMIUM_SLIDER' : 'DEACTIVATE_PREMIUM_SLIDER',
      category: 'ads',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: active
        ? `Ակտիվացվեց Պրեմիում Սլայդերը «${business.name}» բիզնեսի համար (${durationInDays === -1 ? 'Անժամկետ' : `${durationInDays || 30} օր`})`
        : `Անջատվեց Պրեմիում Սլայդերը «${business.name}» բիզնեսի համար`,
      details: { active: Boolean(active), durationInDays },
    });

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

    await logAdminAudit(req, {
      action: 'REORDER_PREMIUM_SLIDER',
      category: 'ads',
      targetType: 'Slider',
      targetName: 'Պրեմիում Սլայդեր',
      summary: `Թարմացվեց Պրեմիում Սլայդերի հերթականությունը (${orderedIds.length} բիզնես)`,
    });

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
        order: 9999,
        isPinned: false,
        pinnedPosition: undefined,
        status: 'none',
        statusLabel: '',
        badgeColor: '',
        foldColor: '',
      };
      syncBusinessPromotionFlags(business);
      await business.save();

      await logAdminAudit(req, {
        action: 'DEACTIVATE_FEATURED_SLIDER',
        category: 'ads',
        targetType: 'Business',
        targetId: business._id,
        targetName: business.name,
        summary: `Հեռացվեց «Առաջարկվող բիզնեսներ» ստատուսը «${business.name}»-ից`,
      });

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

    const attr = getActorAttribution(req);
    business.featuredSlider = {
      active: true,
      expiresAt,
      order: business.featuredSlider?.order ?? 9999,
      isPinned: Boolean(req.body.isPinned ?? business.featuredSlider?.isPinned),
      pinnedPosition:
        req.body.pinnedPosition !== undefined
          ? Number(req.body.pinnedPosition)
          : business.featuredSlider?.pinnedPosition,
      status: status !== undefined ? status : (business.featuredSlider?.status || 'none'),
      statusLabel: statusLabel !== undefined ? statusLabel : (business.featuredSlider?.statusLabel || ''),
      badgeColor: badgeColor !== undefined ? badgeColor : (business.featuredSlider?.badgeColor || ''),
      foldColor: foldColor !== undefined ? foldColor : (business.featuredSlider?.foldColor || ''),
      grantedByRole: attr.grantedByRole,
      grantedByName: attr.grantedByName,
    };
    if (attr.isOwnerAdmin) {
      business.ownerActivatedAt = new Date();
      business.ownerActivatedByName = attr.grantedByName;
    }
    syncBusinessPromotionFlags(business);
    await business.save();

    await logAdminAudit(req, {
      action: 'ACTIVATE_FEATURED_SLIDER',
      category: 'ads',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: `Ակտիվացվեց «Առաջարկվող» կարգավիճակ «${business.name}»-ի համար (${business.featuredSlider.statusLabel || business.featuredSlider.status || 'featured'})`,
      details: { status: business.featuredSlider.status, statusLabel: business.featuredSlider.statusLabel, durationInDays },
    });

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

    await logAdminAudit(req, {
      action: 'REORDER_FEATURED_SLIDER',
      category: 'ads',
      targetType: 'Slider',
      targetName: 'Առաջարկվող Բիզնեսներ',
      summary: `Թարմացվեց «Առաջարկվող բիզնեսներ»-ի հերթականությունը (${orderedIds.length} բիզնես)`,
    });

    res.status(200).json({ success: true });
  }
);

function computeAdminExpiry(durationInDays?: number): Date {
  const expiresAt = new Date();
  if (durationInDays === -1) {
    expiresAt.setFullYear(expiresAt.getFullYear() + 100);
    return expiresAt;
  }
  const safeDays = Math.max(1, Math.min(3650, Number(durationInDays) || 30));
  expiresAt.setDate(expiresAt.getDate() + safeDays);
  return expiresAt;
}

const ADMIN_AD_SECTIONS = [
  'premium_logo_slider',
  'recommended_restaurant',
  'menu_showcase_logo',
  'discover_badge_map',
  'nearby_map_slider',
  'menu_dish_ad',
  'hero_banner',
] as const;

type AdminAdSection = (typeof ADMIN_AD_SECTIONS)[number];

const SECTION_DEFAULT_TITLES: Record<AdminAdSection, string> = {
  premium_logo_slider: 'Գլխավոր էջի լոգոների սլայդեր',
  recommended_restaurant: '«Առաջարկվող բիզնեսներ» բաժին և պիտակ',
  menu_showcase_logo: '«Մենյու և առաջարկներ» բաժնում լոգո և տարբերանշան',
  discover_badge_map: 'Discover վերևի դիրք և քարտեզի ոսկե պին',
  nearby_map_slider: 'Քարտեզի «Մոտակայքում» սլայդերի առաջին շարք',
  menu_dish_ad: 'Մենյուի հատուկ առաջարկ',
  hero_banner: 'Գլխավոր Hero բաններ',
};

// @desc    Grant any ad placement for free from Admin Panel with custom duration, limits & pinning
// @route   POST /api/admin/ads/grant
// @access  Private/Admin
export const grantAdminAd = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const {
      businessId,
      section,
      durationInDays = 30,
      isPinned = false,
      pinnedPosition,
      status = 'recommended',
      statusLabel = '',
      badgeColor = '',
      foldColor = '',
      badgeLabel = 'Հատուկ առաջարկ',
      maxMenuSpecialOffers,
      offerItems,
    } = req.body;

    if (!businessId || !mongoose.Types.ObjectId.isValid(businessId)) {
      res.status(400).json({ success: false, message: 'Valid businessId is required' });
      return;
    }
    if (!ADMIN_AD_SECTIONS.includes(section)) {
      res.status(400).json({ success: false, message: 'Invalid ad section type' });
      return;
    }

    const business: any = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const now = new Date();
    const expiresAt = computeAdminExpiry(durationInDays);
    const resolvedDays = durationInDays === -1 ? 36500 : Math.max(1, Math.min(3650, Number(durationInDays) || 30));
    const parsedPinnedPos =
      pinnedPosition !== undefined && pinnedPosition !== null && pinnedPosition !== ''
        ? Math.max(0, Number(pinnedPosition) || 0)
        : undefined;
    const effectiveOrder = isPinned && parsedPinnedPos !== undefined ? parsedPinnedPos : 9999;

    if (maxMenuSpecialOffers !== undefined) {
      const parsedLimit = Number(maxMenuSpecialOffers);
      business.adLimits = {
        ...(business.adLimits || {}),
        maxMenuSpecialOffers: parsedLimit > 0 ? parsedLimit : undefined,
      };
    }

    if (!Array.isArray(business.promotions)) {
      business.promotions = [];
    }

    const attr = getActorAttribution(req);

    if (section === 'premium_logo_slider') {
      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.premiumSlider?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
    } else if (section === 'recommended_restaurant') {
      business.featured = true;
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.featuredSlider?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        status: status || business.featuredSlider?.status || 'recommended',
        statusLabel: statusLabel !== undefined ? statusLabel : business.featuredSlider?.statusLabel || '',
        badgeColor: badgeColor !== undefined ? badgeColor : business.featuredSlider?.badgeColor || '',
        foldColor: foldColor !== undefined ? foldColor : business.featuredSlider?.foldColor || '',
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
    } else if (section === 'menu_showcase_logo') {
      business.menuShowcase = {
        ...(business.menuShowcase || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.menuShowcase?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        status: status || business.menuShowcase?.status || 'recommended',
        statusLabel: statusLabel !== undefined ? statusLabel : business.menuShowcase?.statusLabel || '',
        badgeColor: badgeColor !== undefined ? badgeColor : business.menuShowcase?.badgeColor || '',
        foldColor: foldColor !== undefined ? foldColor : business.menuShowcase?.foldColor || '',
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
    } else if (section === 'discover_badge_map') {
      business.featured = true;
      business.discoverBoost = {
        ...(business.discoverBoost || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.discoverBoost?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        badgeLabel: badgeLabel || statusLabel || business.discoverBoost?.badgeLabel || '',
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
    } else if (section === 'nearby_map_slider') {
      business.nearbySliderBoost = {
        ...(business.nearbySliderBoost || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.nearbySliderBoost?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        badgeLabel: badgeLabel || statusLabel || business.nearbySliderBoost?.badgeLabel || '',
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
    } else if (section === 'hero_banner') {
      business.featured = true;
      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.premiumSlider?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: true,
        expiresAt,
        order: parsedPinnedPos ?? business.featuredSlider?.order ?? 9999,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        status: status || 'vip',
        statusLabel: statusLabel || '',
        badgeColor: badgeColor || '',
        foldColor: foldColor || '',
        grantedByRole: attr.grantedByRole,
        grantedByName: attr.grantedByName,
      };
    }

    if (section === 'menu_dish_ad') {
      const normalizedOffers = Array.isArray(offerItems) && offerItems.length > 0
        ? offerItems
        : [{ targetItemName: business.name, targetItemType: 'business', tagline: badgeLabel || 'Հատուկ առաջարկ' }];

      for (const offer of normalizedOffers) {
        const parsedSpecial =
          offer.specialPrice !== undefined && Number(offer.specialPrice) > 0
            ? Number(offer.specialPrice)
            : undefined;
        const parsedOriginal =
          offer.originalPrice !== undefined && Number(offer.originalPrice) > 0
            ? Number(offer.originalPrice)
            : undefined;

        const existingIdx = business.promotions.findIndex(
          (p: any) =>
            p.type === 'menu_dish_ad' &&
            ((offer.targetItemId && String(p.targetItemId) === String(offer.targetItemId)) ||
              (offer.targetItemName && p.targetItemName === offer.targetItemName))
        );

        const promoPayload = {
          type: 'menu_dish_ad',
          title: SECTION_DEFAULT_TITLES.menu_dish_ad,
          targetItemId: offer.targetItemId || undefined,
          targetItemName: offer.targetItemName || business.name,
          targetItemImage: offer.targetItemImage || business.logo || '',
          targetItemPrice: parsedSpecial ?? parsedOriginal ?? 0,
          originalPrice: parsedOriginal,
          specialPrice: parsedSpecial,
          badgeLabel: badgeLabel || 'Հատուկ առաջարկ',
          targetItemType: offer.targetItemType || 'dish',
          tagline: offer.tagline || 'Հատուկ առաջարկ մեր մենյուից',
          pricePaid: 0,
          durationDays: resolvedDays,
          active: true,
          status: 'active',
          dismissedNotice: false,
          startsAt: now,
          expiresAt,
          priorityOrder: effectiveOrder,
          isPinned: Boolean(isPinned),
          pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
          grantedByAdmin: true,
          grantedByRole: attr.grantedByRole,
          grantedById: attr.grantedById,
          grantedByName: attr.grantedByName,
          impressions: existingIdx >= 0 ? business.promotions[existingIdx].impressions || 0 : 0,
          clicks: existingIdx >= 0 ? business.promotions[existingIdx].clicks || 0 : 0,
        };

        if (existingIdx >= 0) {
          business.promotions[existingIdx] = {
            ...business.promotions[existingIdx].toObject?.(),
            ...promoPayload,
          };
        } else {
          business.promotions.push(promoPayload);
        }

        if (offer.targetItemId || offer.targetItemName) {
          for (const collection of [business.menu, business.sets]) {
            if (!Array.isArray(collection)) continue;
            collection.forEach((entry: any) => {
              if (String(entry._id) === String(offer.targetItemId) || entry.name === offer.targetItemName) {
                entry.isPromoted = true;
                entry.isSpecialOffer = true;
                entry.promotedUntil = expiresAt;
                if (parsedSpecial !== undefined) entry.specialPrice = parsedSpecial;
                if (offer.tagline) entry.promoTagline = offer.tagline;
              }
            });
          }
        }
      }
    } else {
      // Deactivate any older duplicated self-serve entry of same type or refresh existing active admin entry
      const existingIdx = business.promotions.findIndex((p: any) => p.type === section && p.active);
      const promoPayload = {
        type: section,
        title: SECTION_DEFAULT_TITLES[section as AdminAdSection] || section,
        targetItemName: business.name,
        targetItemImage: business.logo || '',
        targetItemType: 'business',
        badgeLabel: statusLabel || badgeLabel || undefined,
        pricePaid: 0,
        durationDays: resolvedDays,
        active: true,
        status: 'active',
        dismissedNotice: false,
        startsAt: now,
        expiresAt,
        priorityOrder: effectiveOrder,
        isPinned: Boolean(isPinned),
        pinnedPosition: Boolean(isPinned) ? parsedPinnedPos ?? 0 : undefined,
        grantedByAdmin: true,
        grantedByRole: attr.grantedByRole,
        grantedById: attr.grantedById,
        grantedByName: attr.grantedByName,
        impressions: existingIdx >= 0 ? business.promotions[existingIdx].impressions || 0 : 0,
        clicks: existingIdx >= 0 ? business.promotions[existingIdx].clicks || 0 : 0,
      };
      if (existingIdx >= 0) {
        business.promotions[existingIdx] = {
          ...business.promotions[existingIdx].toObject?.(),
          ...promoPayload,
        };
      } else {
        business.promotions.push(promoPayload);
      }
    }

    if (attr.isOwnerAdmin) {
      business.ownerActivatedAt = new Date();
      business.ownerActivatedByName = attr.grantedByName;
    }

    syncBusinessPromotionFlags(business, now);
    await business.save();

    await logAdminAudit(req, {
      action: 'GRANT_ADMIN_AD',
      category: 'ads',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: `Ակտիվացվեց «${SECTION_DEFAULT_TITLES[section as AdminAdSection] || section}» գովազդը «${business.name}» բիզնեսի համար (${durationInDays === -1 ? 'Անժամկետ' : `${resolvedDays} օր`})`,
      details: {
        section,
        durationInDays: durationInDays === -1 ? -1 : resolvedDays,
        isPinned: Boolean(isPinned),
      },
    });

    res.status(200).json({ success: true, data: business });
  }
);

// @desc    Reorder & pin/unpin entries within any placement section
// @route   PUT /api/admin/ads/section-reorder
// @access  Private/Admin
export const reorderSectionAds = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { section, items } = req.body;
    if (!ADMIN_AD_SECTIONS.includes(section) || !Array.isArray(items)) {
      res.status(400).json({ success: false, message: 'Valid section and items array are required' });
      return;
    }

    const sectionFieldMap: Record<string, string> = {
      premium_logo_slider: 'premiumSlider',
      recommended_restaurant: 'featuredSlider',
      menu_showcase_logo: 'menuShowcase',
      discover_badge_map: 'discoverBoost',
      nearby_map_slider: 'nearbySliderBoost',
    };

    if (section === 'menu_dish_ad') {
      const groupedByBiz = new Map<
        string,
        Array<{ promoId?: string; order: number; isPinned: boolean; pinnedPosition?: number }>
      >();
      for (let i = 0; i < items.length; i++) {
        const entry = items[i];
        if (!entry?.businessId) continue;
        const arr = groupedByBiz.get(entry.businessId) || [];
        arr.push({
          promoId: entry.promoId,
          order: typeof entry.order === 'number' ? entry.order : i,
          isPinned: Boolean(entry.isPinned),
          pinnedPosition: Boolean(entry.isPinned)
            ? typeof entry.pinnedPosition === 'number'
              ? entry.pinnedPosition
              : i
            : undefined,
        });
        groupedByBiz.set(entry.businessId, arr);
      }

      for (const [bizId, updates] of groupedByBiz.entries()) {
        const biz: any = await Business.findById(bizId);
        if (!biz || !Array.isArray(biz.promotions)) continue;
        for (const u of updates) {
          biz.promotions.forEach((p: any) => {
            if (p.type === 'menu_dish_ad' && (!u.promoId || String(p._id) === String(u.promoId))) {
              p.priorityOrder = u.order;
              p.isPinned = u.isPinned;
              p.pinnedPosition = u.isPinned ? u.pinnedPosition : undefined;
            }
          });
        }
        await biz.save();
      }
      res.status(200).json({ success: true });
      return;
    }

    const field = sectionFieldMap[section];
    if (field) {
      const bulkOps = items
        .filter((entry: any) => entry?.businessId && mongoose.Types.ObjectId.isValid(entry.businessId))
        .map((entry: any, idx: number) => {
          const ord = typeof entry.order === 'number' ? entry.order : idx;
          const pinned = Boolean(entry.isPinned);
          const pinPos = pinned
            ? typeof entry.pinnedPosition === 'number'
              ? entry.pinnedPosition
              : ord
            : null;
          return {
            updateOne: {
              filter: { _id: entry.businessId },
              update: {
                $set: {
                  [`${field}.order`]: ord,
                  [`${field}.isPinned`]: pinned,
                  ...(pinned
                    ? { [`${field}.pinnedPosition`]: pinPos }
                    : { [`${field}.pinnedPosition`]: undefined }),
                },
              },
            },
          };
        });

      if (bulkOps.length > 0) {
        await Business.bulkWrite(bulkOps);
      }
    }

    await logAdminAudit(req, {
      action: 'REORDER_SECTION_ADS',
      category: 'ads',
      targetType: 'AdSection',
      targetName: SECTION_DEFAULT_TITLES[section as AdminAdSection] || section,
      summary: `Թարմացվեց «${SECTION_DEFAULT_TITLES[section as AdminAdSection] || section}» բաժնի դիրքերն ու ֆիկսումները (${items.length} տարր)`,
      details: { section, itemsCount: items.length },
    });

    res.status(200).json({ success: true });
  }
);

// @desc    Update custom ad limits/quotas for a business
// @route   PUT /api/admin/ads/business/:businessId/limits
// @access  Private/Admin
export const updateBusinessAdLimits = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { businessId } = req.params;
    const { maxMenuSpecialOffers } = req.body;

    const business: any = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const parsedLimit =
      maxMenuSpecialOffers === null || maxMenuSpecialOffers === '' || Number(maxMenuSpecialOffers) <= 0
        ? undefined
        : Math.max(1, Math.min(100, Number(maxMenuSpecialOffers)));

    business.adLimits = {
      ...(business.adLimits || {}),
      maxMenuSpecialOffers: parsedLimit,
    };
    await business.save();

    await logAdminAudit(req, {
      action: 'UPDATE_AD_LIMITS',
      category: 'ads',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: `Փոխվեց «${business.name}» բիզնեսի հատուկ առաջարկների սահմանաչափը (${parsedLimit ?? 'ստանդարտ'})`,
      details: { maxMenuSpecialOffers: parsedLimit ?? null },
    });

    res.status(200).json({ success: true, data: business });
  }
);

// @desc    Revoke / disable any ad placement or menu special offer promo from Admin Panel
// @route   DELETE /api/admin/ads/revoke
// @access  Private/Admin
export const revokeAdminAd = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const payload = { ...(req.query || {}), ...(req.body || {}) };
    const { businessId, section, promoId } = payload as {
      businessId?: string;
      section?: string;
      promoId?: string;
    };

    if (!businessId || !mongoose.Types.ObjectId.isValid(businessId)) {
      res.status(400).json({ success: false, message: 'Valid businessId is required' });
      return;
    }

    const business: any = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const now = new Date();
    const deactivatedItems: any[] = [];
    if (Array.isArray(business.promotions)) {
      business.promotions.forEach((p: any) => {
        const matchPromoId = promoId && String(p._id) === String(promoId);
        const matchSection = !promoId && section && p.type === section;
        if (matchPromoId || matchSection) {
          p.active = false;
          p.status = 'cancelled';
          p.cancelledAt = now;
          deactivatedItems.push(p);
        }
      });
    }

    if (section === 'premium_logo_slider' || section === 'hero_banner') {
      business.premiumSlider = {
        ...(business.premiumSlider || {}),
        active: false,
        isPinned: false,
        pinnedPosition: undefined,
      };
    }
    if (section === 'recommended_restaurant' || section === 'hero_banner') {
      business.featuredSlider = {
        ...(business.featuredSlider || {}),
        active: false,
        isPinned: false,
        pinnedPosition: undefined,
      };
    }
    if (section === 'menu_showcase_logo') {
      business.menuShowcase = {
        ...(business.menuShowcase || {}),
        active: false,
        isPinned: false,
        pinnedPosition: undefined,
      };
    }
    if (section === 'discover_badge_map') {
      business.discoverBoost = {
        ...(business.discoverBoost || {}),
        active: false,
        isPinned: false,
        pinnedPosition: undefined,
      };
    }
    if (section === 'nearby_map_slider') {
      business.nearbySliderBoost = {
        ...(business.nearbySliderBoost || {}),
        active: false,
        isPinned: false,
        pinnedPosition: undefined,
      };
    }

    const stillActive = getActivePromotions(business.promotions, now);
    if (section === 'menu_dish_ad' || promoId) {
      for (const d of deactivatedItems) {
        clearUnusedMenuItemFlags(business, stillActive, d.targetItemId, d.targetItemName);
      }
      if (!promoId && section === 'menu_dish_ad') {
        clearUnusedMenuItemFlags(business, stillActive);
      }
    }

    syncBusinessPromotionFlags(business, now);
    await business.save();

    await logAdminAudit(req, {
      action: 'REVOKE_ADMIN_AD',
      category: 'ads',
      targetType: 'Business',
      targetId: business._id,
      targetName: business.name,
      summary: `Դադարեցվեց գովազդը «${business.name}» բիզնեսի համար (${section ? SECTION_DEFAULT_TITLES[section as AdminAdSection] || section : 'տեղադրում'})`,
      details: { section: section || null, promoId: promoId || null },
    });

    res.status(200).json({ success: true, data: business });
  }
);
