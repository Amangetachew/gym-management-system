const mongoose = require('mongoose');

// One exercise entry inside a PlanDay
const PlanExerciseSchema = new mongoose.Schema(
  {
    planDayId:   { type: mongoose.Schema.Types.ObjectId, ref: 'PlanDay', required: true },
    exerciseId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise', required: true },
    orderIndex:  { type: Number, default: 0 },
    groupId:     { type: String, default: '' }, // superset / circuit grouping
    sets:        { type: Number, default: 3 },
    reps:        { type: String, default: '10' }, // '8-10', '30s', 'AMRAP'
    restSeconds: { type: Number, default: 60 },
    weight:      { type: String, default: '' },  // '60kg', '70% 1RM'
    tempo:       { type: String, default: '' },  // '3-1-2'
    rpe:         { type: Number },               // 1-10
    notes:       { type: String, default: '' },
  },
  { timestamps: true }
);

PlanExerciseSchema.index({ planDayId: 1, orderIndex: 1 });

module.exports = mongoose.model('PlanExercise', PlanExerciseSchema);
