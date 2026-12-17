const mongoose = require('mongoose');

// One day inside a WorkoutPlan (e.g. Day 1: Push)
const PlanDaySchema = new mongoose.Schema(
  {
    planId:     { type: mongoose.Schema.Types.ObjectId, ref: 'WorkoutPlan', required: true },
    dayNumber:  { type: Number, required: true }, // 1, 2, 3 …
    title:      { type: String, default: '' },    // 'Push Day', 'Rest', etc.
    notes:      { type: String, default: '' },
    isRest:     { type: Boolean, default: false },
  },
  { timestamps: true }
);

PlanDaySchema.index({ planId: 1, dayNumber: 1 });

module.exports = mongoose.model('PlanDay', PlanDaySchema);
