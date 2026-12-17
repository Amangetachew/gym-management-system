const mongoose = require('mongoose');

// A pause of a subscription (SRS 3.6). When the freeze ends, the subscription
// end date is extended by the days actually frozen (FR-FRZ-03, BR-06).
const FreezeSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', required: true, index: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
    startDate: { type: Date, required: true },
    plannedEndDate: { type: Date }, // optional at creation
    actualEndDate: { type: Date }, // set when the freeze ends (planned or early)
    reason: { type: String, required: true },
    daysApplied: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    endedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    endedEarly: { type: Boolean, default: false },
  },
  { timestamps: true }
);

FreezeSchema.index({ memberId: 1, actualEndDate: 1 }); // open freeze lookup
FreezeSchema.index({ plannedEndDate: 1, actualEndDate: 1 }); // daily job overdue check

module.exports = mongoose.model('Freeze', FreezeSchema);
