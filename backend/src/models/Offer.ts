import mongoose, { Schema, Document } from 'mongoose';

export type OfferPricingMode = 'per_person' | 'flat_package';
export type OfferServiceKind = 'photo_video' | 'decor' | 'music' | 'host' | 'cake' | 'other';

export interface IOfferFoodItem {
  id: string;
  name: string;
  category?: string;
  weight?: string;
  description?: string;
  image?: string;
  includedByDefault: boolean;
  removable?: boolean;
  maxQty?: number;
  priceUnit: 'per_person' | 'fixed';
  unitPriceDelta: number;
}

export interface IOfferExtraService {
  id: string;
  name: string;
  kind: OfferServiceKind;
  description?: string;
  price: number;
  pricingType: 'fixed' | 'per_person';
}

export interface IOffer extends Document {
  business: mongoose.Types.ObjectId;
  packageName: string;
  pricingMode?: OfferPricingMode;
  pricePerPerson?: number;
  minGuests?: number;
  maxGuests?: number;
  image?: string;
  description?: string;
  foodItems?: IOfferFoodItem[];
  extraServices?: IOfferExtraService[];
  dishes: string[];
  dishesEn?: string[];
  dishesRu?: string[];
  pax: number;
  price: number;
  inclusions: string[];
  location: string;
  atmosphere?: string;
  cuisine?: string;
  entertainment?: string;
  amenities?: string[];
  embedding?: number[];
  createdAt: Date;
  updatedAt: Date;
}

const offerSchema = new Schema<IOffer>(
  {
    business: {
      type: Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    packageName: {
      type: String,
      required: [true, 'Please provide a package name'],
      trim: true,
    },
    pricingMode: {
      type: String,
      enum: ['per_person', 'flat_package'],
      default: 'flat_package',
    },
    pricePerPerson: {
      type: Number,
      min: 0,
      default: 0,
    },
    minGuests: {
      type: Number,
      min: 1,
      default: 10,
    },
    maxGuests: {
      type: Number,
      min: 1,
      default: 250,
    },
    image: {
      type: String,
    },
    description: {
      type: String,
      trim: true,
    },
    foodItems: [
      {
        id: { type: String, required: true },
        name: { type: String, required: true, trim: true },
        category: { type: String, trim: true },
        weight: { type: String, trim: true },
        description: { type: String, trim: true },
        image: { type: String },
        includedByDefault: { type: Boolean, default: true },
        removable: { type: Boolean, default: true },
        maxQty: { type: Number, min: 1, default: 3 },
        priceUnit: { type: String, enum: ['per_person', 'fixed'], default: 'per_person' },
        unitPriceDelta: { type: Number, default: 0 },
      },
    ],
    extraServices: [
      {
        id: { type: String, required: true },
        name: { type: String, required: true, trim: true },
        kind: {
          type: String,
          enum: ['photo_video', 'decor', 'music', 'host', 'cake', 'other'],
          default: 'other',
        },
        description: { type: String, trim: true },
        price: { type: Number, min: 0, default: 0 },
        pricingType: { type: String, enum: ['fixed', 'per_person'], default: 'fixed' },
      },
    ],
    dishes: {
      type: [String],
      default: [],
    },
    dishesEn: {
      type: [String],
      default: [],
    },
    dishesRu: {
      type: [String],
      default: [],
    },
    pax: {
      type: Number,
      required: [true, 'Please specify the number of people (pax)'],
      min: 1,
    },
    price: {
      type: Number,
      required: [true, 'Please provide the package price'],
      min: 0,
    },
    inclusions: {
      type: [String],
      default: [],
    },
    location: {
      type: String,
      required: [true, 'Please provide the exact location for this offer'],
    },
    atmosphere: {
      type: String,
      default: 'family',
    },
    cuisine: {
      type: String,
    },
    entertainment: {
      type: String,
    },
    amenities: {
      type: [String],
      default: [],
    },
    embedding: {
      type: [Number],
      index: false,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for fast AI assistant search & multi-field filtering
offerSchema.index({ business: 1 });
offerSchema.index({ pax: 1, price: 1, atmosphere: 1, cuisine: 1 });
offerSchema.index({
  packageName: 'text',
  dishes: 'text',
  dishesEn: 'text',
  dishesRu: 'text',
  inclusions: 'text',
  location: 'text',
  atmosphere: 'text',
  cuisine: 'text',
});

export default mongoose.model<IOffer>('Offer', offerSchema);
