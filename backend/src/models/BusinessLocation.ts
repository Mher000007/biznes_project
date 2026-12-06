import mongoose, { Schema, Document } from 'mongoose';

export interface IOperatingHourEntry {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

export interface IBusinessLocation extends Document {
  business: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  address: string;
  city: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  phone?: string;
  workingHours?: string;
  operatingHours?: IOperatingHourEntry[];
  coverImage?: string;
  images?: string[];
  rating: number;
  reviewCount: number;
  isPrimary: boolean;
  active: boolean;
  status: 'approved' | 'pending_review' | 'rejected';
  externalPlaceId?: mongoose.Types.ObjectId;
  requestedExternalPlaceId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const businessLocationSchema = new Schema<IBusinessLocation>({
  business: {
    type: Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  name: {
    type: String,
    required: [true, 'Please provide a location name (e.g. Headquarters)'],
    trim: true,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000,
  },
  address: {
    type: String,
    required: true,
  },
  city: {
    type: String,
    required: true,
  },
  coordinates: {
    latitude: Number,
    longitude: Number,
  },
  phone: String,
  workingHours: String,
  operatingHours: [
    {
      day: String,
      open: String,
      close: String,
      closed: { type: Boolean, default: false },
    },
  ],
  coverImage: String,
  images: {
    type: [String],
    default: [],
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
    min: 0,
  },
  isPrimary: {
    type: Boolean,
    default: false,
  },
  active: {
    type: Boolean,
    default: true,
  },
  status: {
    type: String,
    enum: ['approved', 'pending_review', 'rejected'],
    default: 'approved',
  },
  externalPlaceId: {
    type: Schema.Types.ObjectId,
    ref: 'ExternalPlace',
  },
  requestedExternalPlaceId: {
    type: Schema.Types.ObjectId,
    ref: 'ExternalPlace',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

businessLocationSchema.index({ business: 1, active: 1 });

export default mongoose.model<IBusinessLocation>('BusinessLocation', businessLocationSchema);
