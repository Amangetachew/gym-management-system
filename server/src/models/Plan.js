const mongoose = require('mongoose');

// A membership type sold by one branch. Each branch has its own plans and
// prices (FR-BR-06). Sold plans are deactivated, never deleted (FR-PLN-04).
// Price changes never alter subscriptions already sold (FR-PLN-03, BR-04).
const PlanSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    name: { type: String, required: true, trim: true }, // English
    nameAm: { type: String, default: '' }, // Amharic (kept for future i18n)
    durationMonths: { type: Number, required: true, min: 1, max: 60 },
    price: { type: mongoose.Schema.Types.Decimal128, required: true },
    active: { type: Boolean, default: true },
    soldCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

PlanSchema.index({ branchId: 1, active: 1 }); // selling: active plans per branch

module.exports = mongoose.model('Plan', PlanSchema);
