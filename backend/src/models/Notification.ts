import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  title: string;
  message: string;
  category?: 'news' | 'offer' | 'system';
  senderLabel?: string;
  recipients: mongoose.Types.ObjectId[];
  broadcast: boolean;
  readBy: mongoose.Types.ObjectId[];
  channels?: {
    inApp: boolean;
    sms: boolean;
    email?: boolean;
  };
  smsStats?: {
    targetedUsers: number;
    phonesFound: number;
    deliveredCount: number;
    mockCount: number;
    failedCount: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    category: { type: String, enum: ['news', 'offer', 'system'], default: 'system' },
    senderLabel: { type: String, default: 'Treeo' },
    recipients: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    broadcast: { type: Boolean, default: false },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    channels: {
      inApp: { type: Boolean, default: true },
      sms: { type: Boolean, default: false },
      email: { type: Boolean, default: false },
    },
    smsStats: {
      targetedUsers: { type: Number, default: 0 },
      phonesFound: { type: Number, default: 0 },
      deliveredCount: { type: Number, default: 0 },
      mockCount: { type: Number, default: 0 },
      failedCount: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

export default mongoose.models.Notification || mongoose.model<INotification>('Notification', notificationSchema);
