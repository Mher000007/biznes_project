import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { tryOptionalAuth, AuthRequest } from '../middleware/auth.js';
import Review, { recalculateReviewAggregates } from '../models/Review.js';
import Business from '../models/Business.js';
import BusinessLocation from '../models/BusinessLocation.js';
import Booking from '../models/Booking.js';
import { asyncHandler } from '../middleware/errorHandler.js';

// ─── GET reviews for a business (supports ?locationId= branch filter) ────────
export const getReviews = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { businessId } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const skip = (page - 1) * limit;
    const locationFilterParam = typeof req.query.locationId === 'string' ? req.query.locationId.trim() : '';

    if (!businessId.match(/^[0-9a-fA-F]{24}$/)) {
      res.status(400).json({ success: false, message: 'Invalid business ID' });
      return;
    }

    const business = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const optionalUser = await tryOptionalAuth(req);
    const requesterId = optionalUser?.id;
    const requesterRole = optionalUser?.role;

    const isOwnerOrAdmin =
      (requesterId && business.owner.toString() === requesterId) ||
      requesterRole === 'admin';

    const query: any = { business: businessId };
    if (!isOwnerOrAdmin) {
      query.status = { $ne: 'resolved_deleted' };
    }

    if (locationFilterParam && locationFilterParam !== 'all' && mongoose.Types.ObjectId.isValid(locationFilterParam)) {
      query.location = new mongoose.Types.ObjectId(locationFilterParam);
    }

    const matchQuery: any = {
      ...query,
      business: new mongoose.Types.ObjectId(businessId),
    };

    const [reviews, total, distributionRaw, branchSummaries] = await Promise.all([
      Review.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('author', 'name avatar')
        .populate('location', 'name address city rating reviewCount coverImage isPrimary'),
      Review.countDocuments(query),
      Review.aggregate([
        { $match: matchQuery },
        { $group: { _id: '$rating', count: { $sum: 1 } } },
      ]),
      BusinessLocation.find({ business: businessId, active: { $ne: false } })
        .select('name address city rating reviewCount coverImage isPrimary')
        .sort({ isPrimary: -1, createdAt: 1 })
        .lean(),
    ]);

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    distributionRaw.forEach((item: any) => {
      if (item._id >= 1 && item._id <= 5) {
        distribution[item._id as 1 | 2 | 3 | 4 | 5] = item.count;
      }
    });

    res.status(200).json({
      success: true,
      data: reviews,
      distribution,
      branchSummaries,
      pagination: {
        current: page,
        total: Math.ceil(total / limit),
        count: reviews.length,
        total_count: total,
      },
    });
  }
);

// ─── CREATE review (authenticated + verified users, per branch) ───────────────
export const createReview = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { businessId } = req.params;
    const { rating, comment, image, images, videos, locationId } = req.body;

    if (!businessId.match(/^[0-9a-fA-F]{24}$/)) {
      res.status(400).json({ success: false, message: 'Invalid business ID' });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        message: 'Please sign in and verify your email to submit a review.',
      });
      return;
    }

    const parsedRating = Number(rating);
    if (!parsedRating || parsedRating < 1 || parsedRating > 5 || !Number.isInteger(parsedRating)) {
      res.status(400).json({ success: false, message: 'Rating must be a whole number between 1 and 5' });
      return;
    }

    if (!comment || typeof comment !== 'string') {
      res.status(400).json({ success: false, message: 'Comment is required' });
      return;
    }

    const trimmed = comment.trim();
    if (trimmed.length < 10) {
      res.status(400).json({ success: false, message: 'Comment must be at least 10 characters' });
      return;
    }
    if (trimmed.length > 1000) {
      res.status(400).json({ success: false, message: 'Comment cannot exceed 1000 characters' });
      return;
    }

    const business = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    if (business.owner.toString() === userId) {
      res.status(403).json({ success: false, message: 'You cannot review your own business' });
      return;
    }

    // Resolve target branch location (either explicitly chosen or primary branch)
    let resolvedLocationId: mongoose.Types.ObjectId | undefined;
    if (locationId) {
      if (!mongoose.Types.ObjectId.isValid(String(locationId))) {
        res.status(400).json({ success: false, message: 'Invalid branch/location ID' });
        return;
      }
      const foundBranch = await BusinessLocation.findOne({ _id: locationId, business: businessId });
      if (!foundBranch) {
        res.status(404).json({ success: false, message: 'Selected branch not found for this business' });
        return;
      }
      resolvedLocationId = foundBranch._id;
    } else {
      const primaryBranch = await BusinessLocation.findOne({ business: businessId }).sort({ isPrimary: -1, createdAt: 1 });
      if (primaryBranch) {
        resolvedLocationId = primaryBranch._id;
      }
    }

    // Auto-verify badge if user completed/confirmed a booking for this business/branch
    const completedBooking = await Booking.exists({
      business: businessId,
      customerUserId: userId,
      status: { $in: ['confirmed', 'completed'] },
      ...(resolvedLocationId ? { locationId: resolvedLocationId } : {}),
    });

    const resolvedAuthorName = req.user?.name || 'User';

    // Check duplicate review for this specific branch of the business
    const duplicateQuery: Record<string, any> = {
      business: businessId,
      author: userId,
      ...(resolvedLocationId
        ? { location: resolvedLocationId }
        : { $or: [{ location: { $exists: false } }, { location: null }] }),
    };

    const existing = await Review.findOne(duplicateQuery);
    if (existing) {
      existing.rating = parsedRating;
      existing.comment = trimmed;
      if (Array.isArray(images)) existing.images = images;
      if (Array.isArray(videos)) existing.videos = videos;
      if (completedBooking) existing.isVerified = true;
      existing.authorName = resolvedAuthorName;
      existing.updatedAt = new Date();
      await existing.save();

      await recalculateReviewAggregates(businessId, resolvedLocationId);
      await existing.populate('author', 'name avatar');
      await existing.populate('location', 'name address city rating reviewCount coverImage isPrimary');

      res.status(200).json({
        success: true,
        message: 'Your review has been updated successfully',
        data: existing,
      });
      return;
    }

    const review = await Review.create({
      business: businessId,
      ...(resolvedLocationId ? { location: resolvedLocationId } : {}),
      author: userId,
      authorName: resolvedAuthorName,
      rating: parsedRating,
      comment: trimmed,
      isVerified: Boolean(completedBooking),
      image: image || (images && images.length > 0 ? images[0] : undefined),
      images: images || [],
      videos: videos || [],
    });

    await recalculateReviewAggregates(businessId, resolvedLocationId);
    await review.populate('author', 'name avatar');
    await review.populate('location', 'name address city rating reviewCount coverImage isPrimary');

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      data: review,
    });
  }
);

// ─── DELETE review (owner of review or admin) ─────────────────────────────────
export const deleteReview = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { reviewId } = req.params;

    if (!reviewId.match(/^[0-9a-fA-F]{24}$/)) {
      res.status(400).json({ success: false, message: 'Invalid review ID' });
      return;
    }

    const review = await Review.findById(reviewId);
    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found' });
      return;
    }

    const isOwner = review.author ? review.author.toString() === req.user?.id : false;
    const isAdmin = req.user?.role === 'admin';

    if (!isOwner && !isAdmin) {
      res.status(403).json({ success: false, message: 'Not authorized to delete this review' });
      return;
    }

    await Review.findByIdAndDelete(reviewId);
    await recalculateReviewAggregates(review.business, review.location);

    res.status(200).json({
      success: true,
      message: 'Review deleted successfully',
    });
  }
);

// ─── MARK review as helpful ───────────────────────────────────────────────────
export const markHelpful = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { reviewId } = req.params;

    if (!reviewId.match(/^[0-9a-fA-F]{24}$/)) {
      res.status(400).json({ success: false, message: 'Invalid review ID' });
      return;
    }

    const review = await Review.findByIdAndUpdate(
      reviewId,
      { $inc: { helpfulCount: 1 } },
      { new: true }
    );

    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found' });
      return;
    }

    res.status(200).json({
      success: true,
      data: { helpfulCount: review.helpfulCount },
    });
  }
);

// ─── REPORT review ───────────────────────────────────────────────────────────
export const reportReview = asyncHandler(
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { businessId, reviewId } = req.params;
    const { reportedReason } = req.body;

    if (!businessId.match(/^[0-9a-fA-F]{24}$/) || !reviewId.match(/^[0-9a-fA-F]{24}$/)) {
      res.status(400).json({ success: false, message: 'Invalid ID format' });
      return;
    }

    if (!reportedReason || typeof reportedReason !== 'string' || reportedReason.trim().length < 5) {
      res.status(400).json({ success: false, message: 'Reported reason must be at least 5 characters' });
      return;
    }

    const business = await Business.findById(businessId);
    if (!business) {
      res.status(404).json({ success: false, message: 'Business not found' });
      return;
    }

    const isOwner = business.owner.toString() === req.user?.id;
    const isAdmin = req.user?.role === 'admin';
    if (!isOwner && !isAdmin) {
      res.status(403).json({ success: false, message: 'Only the business owner can report reviews' });
      return;
    }

    const review = await Review.findOne({ _id: reviewId, business: businessId });
    if (!review) {
      res.status(404).json({ success: false, message: 'Review not found for this business' });
      return;
    }

    if (review.status === 'reported') {
      res.status(400).json({ success: false, message: 'Review is already under review' });
      return;
    }

    review.status = 'reported';
    review.reportedReason = reportedReason.trim();
    review.reportedAt = new Date();

    await review.save();

    res.status(200).json({
      success: true,
      message: 'Review reported successfully',
      data: review,
    });
  }
);

// ─── GET all reviews globally (e.g. for homepage review feed) ─────────────────
export const getAllReviews = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(50, parseInt(req.query.limit as string) || 10);
    const skip = (page - 1) * limit;

    const reviews = await Review.find({ status: { $ne: 'resolved_deleted' } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('author', 'name avatar')
      .populate('business', 'name slug address city images logo coverImageUrl')
      .populate('location', 'name address city rating coverImage');

    res.status(200).json({
      success: true,
      data: reviews,
    });
  }
);
