const mongoose = require('mongoose');

// Append-only audit log (FR-AUD-01..04). Not editable or deletable through
// the application; kept for at least 2 years.
const AuditLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String }, // snapshot
    userRole: { type: String },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true },
    action: { type: String, required: true, index: true }, // e.g. 'member.update', 'payment.void'
    entity: { type: String, required: true }, // 'member', 'subscription', ...
    entityId: { type: mongoose.Schema.Types.ObjectId },
    before: { type: mongoose.Schema.Types.Mixed }, // old values (FR-AUD-02)
    after: { type: mongoose.Schema.Types.Mixed },
    detail: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ entity: 1, createdAt: -1 });
AuditLogSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', AuditLogSchema);
