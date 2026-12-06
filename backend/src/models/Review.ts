import mongoose, { Schema, Document } from 'mongoose';

export interface IReview extends Document {
  business: mongoose.Types.ObjectId;
  location?: mongoose.Types.ObjectId;
  author?: mongoose.Types.ObjectId;
  authorName: string;      // denormalised snapshot for fast reads
  rating: number;          // 1–5
  comment: string;         // max 1000 chars
  isVerified: boolean;     // set true if reviewer actually completed a booking
  helpfulCount: number;    // likes/helpful votes
  status: 'approved' | 'reported' | 'resolved_kept' | 'resolved_deleted';
  reportedReason?: string;
  adminReply?: string;
  reportedAt?: Date;
  image?: string; // legacy support
  images?: string[];
  videos?: string[];
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    business: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    location: {
      type: Schema.Types.ObjectId,
      ref: 'BusinessLocation',
      required: false,
      index: true,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: [80, 'Author name too long'],
    },
    rating: {
      type: Number,
      required: [true, 'Please provide a rating'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
    },
    comment: {
      type: String,
      required: [true, 'Please provide a review comment'],
      trim: true,
      minlength: [10, 'Comment must be at least 10 characters'],
      maxlength: [1000, 'Comment cannot exceed 1000 characters'],
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    helpfulCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['approved', 'reported', 'resolved_kept', 'resolved_deleted'],
      default: 'approved',
      required: true,
    },
    reportedReason: {
      type: String,
      trim: true,
      maxlength: [1000, 'Reason cannot exceed 1000 characters'],
    },
    adminReply: {
      type: String,
      trim: true,
      maxlength: [1000, 'Reply cannot exceed 1000 characters'],
    },
    reportedAt: {
      type: Date,
    },
    image: {
      type: String,
      trim: true,
    },
    images: [
      {
        type: String,
        trim: true,
      },
    ],
    videos: [
      {
        type: String,
        trim: true,
      },
    ],
  },
  {
    timestamps: true,
  }
);

// One review per authenticated user per specific branch (location) of a business
reviewSchema.index(
  { business: 1, location: 1, author: 1 },
  {
    unique: true,
    partialFilterExpression: { author: { $exists: true, $ne: null } },
  }
);

export async function recalculateReviewAggregates(
  businessId: mongoose.Types.ObjectId | string,
  locationId?: mongoose.Types.ObjectId | string | null
): Promise<void> {
  const ReviewModel = mongoose.model('Review');
  const BusinessModel = mongoose.model('Business');
  const LocationModel = mongoose.model('BusinessLocation');

  const bizObjectId = new mongoose.Types.ObjectId(String(businessId));

  const bizAgg = await ReviewModel.aggregate([
    { $match: { business: bizObjectId, status: { $ne: 'resolved_deleted' } } },
    {
      $group: {
        _id: '$business',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (bizAgg.length > 0) {
    await BusinessModel.findByIdAndUpdate(bizObjectId, {
      rating: Math.round(bizAgg[0].avgRating * 10) / 10,
      reviewCount: bizAgg[0].count,
    });
  } else {
    await BusinessModel.findByIdAndUpdate(bizObjectId, {
      rating: 0,
      reviewCount: 0,
    });
  }

  if (locationId && mongoose.Types.ObjectId.isValid(String(locationId))) {
    const locObjectId = new mongoose.Types.ObjectId(String(locationId));
    const locAgg = await ReviewModel.aggregate([
      {
        $match: {
          business: bizObjectId,
          location: locObjectId,
          status: { $ne: 'resolved_deleted' },
        },
      },
      {
        $group: {
          _id: '$location',
          avgRating: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]);

    if (locAgg.length > 0) {
      await LocationModel.findByIdAndUpdate(locObjectId, {
        rating: Math.round(locAgg[0].avgRating * 10) / 10,
        reviewCount: locAgg[0].count,
      });
    } else {
      await LocationModel.findByIdAndUpdate(locObjectId, {
        rating: 0,
        reviewCount: 0,
      });
    }
  }
}

reviewSchema.post('save', async function () {
  await recalculateReviewAggregates(this.business, this.location);
});

reviewSchema.post('findOneAndDelete', async function (doc) {
  if (!doc) return;
  await recalculateReviewAggregates(doc.business, doc.location);
});

export default mongoose.model<IReview>('Review', reviewSchema);
