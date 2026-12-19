import mongoose, { Schema, Document } from 'mongoose';

export interface IBooking extends Document {
  business: mongoose.Types.ObjectId;
  customerUserId?: mongoose.Types.ObjectId;
  customerName: string;
  customerPhone: string;
  date: Date;
  timeSlot: string;
  serviceName: string;
  totalPrice: number;
  depositAmount?: number;
  paidAmount?: number;
  refundedAmount?: number;
  paymentStatus?: 'unpaid' | 'deposit_paid' | 'fully_paid' | 'refunded';
  paymentCardLast4?: string;
  settledAt?: Date;
  settlementNote?: string;
  customMenuItems?: Array<{
    itemId?: string;
    name: string;
    itemType: 'dish' | 'set' | 'custom' | 'package' | 'service';
    quantity: number;
    unitPrice: number;
    weight?: string;
    notes?: string;
  }>;
  customMenuSubtotal?: number;
  eventPackageId?: mongoose.Types.ObjectId;
  guestCount?: number;
  earnedCoinsPercent?: number;
  earnedCoins?: number;
  customRequests?: string;
  locationId?: mongoose.Types.ObjectId;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  qrToken?: string;
  verificationCode?: string;
  codeRedeemed?: boolean;
  redeemedCode?: string;
  qrVerifiedAt?: Date;
  webhookTriggered: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>({
  business: {
    type: Schema.Types.ObjectId,
    ref: 'Business',
    required: [true, 'Booking must belong to a business'],
  },
  customerUserId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
  },
  customerName: {
    type: String,
    required: [true, 'Please provide customer name'],
    trim: true,
  },
  customerPhone: {
    type: String,
    required: [true, 'Please provide customer phone number'],
    trim: true,
  },
  date: {
    type: Date,
    required: [true, 'Please provide booking date'],
  },
  timeSlot: {
    type: String,
    required: [true, 'Please provide booking time slot'],
  },
  serviceName: {
    type: String,
    required: [true, 'Please provide service name'],
  },
  totalPrice: {
    type: Number,
    required: [true, 'Please provide total price'],
  },
  depositAmount: {
    type: Number,
    default: 0,
  },
  paidAmount: {
    type: Number,
    default: 0,
  },
  refundedAmount: {
    type: Number,
    default: 0,
  },
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'deposit_paid', 'fully_paid', 'refunded'],
    default: 'unpaid',
  },
  paymentCardLast4: {
    type: String,
  },
  settledAt: {
    type: Date,
  },
  settlementNote: {
    type: String,
    maxlength: 400,
  },
  customMenuItems: [{
    itemId: String,
    name: { type: String, required: true },
    itemType: { type: String, enum: ['dish', 'set', 'custom', 'package', 'service'], default: 'dish' },
    quantity: { type: Number, default: 1 },
    unitPrice: { type: Number, default: 0 },
    weight: String,
    notes: String,
  }],
  customMenuSubtotal: {
    type: Number,
    default: 0,
  },
  eventPackageId: {
    type: Schema.Types.ObjectId,
    ref: 'Offer',
  },
  guestCount: {
    type: Number,
    min: 1,
  },
  earnedCoinsPercent: {
    type: Number,
  },
  earnedCoins: {
    type: Number,
  },
  customRequests: {
    type: String,
  },
  locationId: {
    type: Schema.Types.ObjectId,
    ref: 'BusinessLocation',
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'completed'],
    default: 'pending',
  },
  qrToken: {
    type: String,
    unique: true,
    sparse: true,
  },
  verificationCode: {
    type: String,
    unique: true,
    sparse: true,
  },
  codeRedeemed: {
    type: Boolean,
    default: false,
  },
  redeemedCode: {
    type: String,
  },
  qrVerifiedAt: {
    type: Date,
  },
  webhookTriggered: {
    type: Boolean,
    default: false,
  },
  notes: {
    type: String,
  }
}, {
  timestamps: true
});

// Indexes
bookingSchema.index({ business: 1, date: 1 });

export default mongoose.model<IBooking>('Booking', bookingSchema);
