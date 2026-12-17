const mongoose = require('mongoose');

// Money received (SRS 3.8). Payments are immutable: mistakes are corrected by
// the Owner voiding with a reason, which creates a reversing record (FR-PAY-05,
// BR-09). Category + verification status fields are the Phase 2 preparation
// from addendum 2.3 #1 and #4.
const PaymentSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    receiptNo: { type: String }, // R-G1-2026-000045; reversals have none
    type: { type: String, enum: ['payment', 'reversal'], default: 'payment' },
    linkToPaymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription' },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true },
    method: { type: String, enum: ['cash', 'transfer'], required: true },
    transferReference: { type: String, default: '' }, // required for transfer (BR-08)
    transferChannel: { type: String, default: '' }, // e.g. CBE, Telebirr
    screenshotUrl: { type: String, default: '' }, // JPG/PNG up to 5 MB (FR-PAY-02)
    category: {
      type: String,
      enum: ['subscription', 'pt_package', 'locker_fee', 'locker_deposit', 'other'],
      default: 'subscription',
    },
    categoryNote: { type: String, default: '' },
    verificationStatus: {
      type: String,
      enum: ['not_required', 'pending', 'verified', 'rejected'],
      default: 'not_required',
    }, // cash = not_required; transfer starts pending (P2-TV-01)
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    rejectionReason: { type: String, default: '' },
    voided: { type: Boolean, default: false, index: true },
    voidedReason: { type: String, default: '' },
    voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    voidedAt: { type: Date },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receivedByName: { type: String }, // snapshot for receipts/reports
    paidAt: { type: Date, required: true }, // set automatically (FR-PAY-01)
  },
  { timestamps: true }
);

PaymentSchema.index({ branchId: 1, paidAt: -1 });
PaymentSchema.index({ branchId: 1, receivedBy: 1, paidAt: -1 }); // daily till summary
PaymentSchema.index({ branchId: 1, transferReference: 1 }, { sparse: true });

module.exports = mongoose.model('Payment', PaymentSchema);
