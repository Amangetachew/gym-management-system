const mongoose = require('mongoose');

// One purchase or renewal of a plan (SRS 3.5). Status is computed from dates
// and freezes, never typed by hand (BR-13); stored here denormalised and
// refreshed by services and the daily job (FR-SUB-06).
// 'scheduled' covers renewals that start in the future (FR-SUB-03 allows the
// new subscription to begin the day after the current one ends).
const SubscriptionSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
    planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },
    planName: { type: String, required: true }, // copied at sale (BR-04)
    durationMonths: { type: Number, required: true }, // copied at sale
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['scheduled', 'active', 'frozen', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    // Prices copied at sale (BR-04). Money = Decimal128 (NFR-10).
    listPrice: { type: mongoose.Schema.Types.Decimal128, required: true },
    discountAmount: { type: mongoose.Schema.Types.Decimal128, default: mongoose.Types.Decimal128.fromString('0.00') },
    discountReason: { type: String, default: '' }, // FR-DSC-01 reason required when discount > 0
    discountPercent: { type: Number, default: 0 },
    finalPrice: { type: mongoose.Schema.Types.Decimal128, required: true },
    freezeDaysUsed: { type: Number, default: 0 }, // total frozen days applied so far
    cancelledReason: { type: String, default: '' },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    soldBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
  },
  { timestamps: true }
);

SubscriptionSchema.index({ memberId: 1, startDate: 1 });
SubscriptionSchema.index({ branchId: 1, status: 1, endDate: 1 }); // daily job + expiry reports
SubscriptionSchema.index({ status: 1, endDate: 1 });               // daily job status refresh

module.exports = mongoose.model('Subscription', SubscriptionSchema);
