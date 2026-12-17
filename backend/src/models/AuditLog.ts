import mongoose, { Schema, Document } from 'mongoose';

export interface IAuditLog extends Document {
  action: string; // e.g. 'CREATE_PROMO', 'GRANT_ADMIN_AD', 'STAFF_LOGIN', 'APPROVE_BUSINESS'
  category?: string;
  performedBy: mongoose.Types.ObjectId;
  performedByName?: string;
  performedByEmail?: string;
  performedByRole?: 'admin' | 'staff' | 'user' | 'business_owner' | string;
  targetType: string; // e.g. 'PromoCode', 'Business', 'Booking', 'User', 'HeroMedia'
  targetId?: mongoose.Types.ObjectId | string;
  targetName?: string;
  summary?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Schema.Types.Mixed;
  createdAt: Date;
  updatedAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>({
  action: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    default: 'general',
  },
  performedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  performedByName: {
    type: String,
  },
  performedByEmail: {
    type: String,
  },
  performedByRole: {
    type: String,
  },
  targetType: {
    type: String,
    required: true,
  },
  targetId: {
    type: Schema.Types.Mixed,
  },
  targetName: {
    type: String,
  },
  summary: {
    type: String,
  },
  ipAddress: {
    type: String,
  },
  userAgent: {
    type: String,
  },
  details: {
    type: Schema.Types.Mixed,
  }
}, {
  timestamps: true,
});

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ performedBy: 1, createdAt: -1 });
auditLogSchema.index({ performedByRole: 1, createdAt: -1 });

export default mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
