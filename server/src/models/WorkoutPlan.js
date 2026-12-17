const mongoose = require('mongoose');

const WorkoutPlanSchema = new mongoose.Schema(
  {
    trainerId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    branchId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' },
    name:          { type: String, required: true, trim: true },
    goal: {
      type: String,
      enum: ['weight_loss','muscle_gain','strength','endurance','rehab','general_fitness','other'],
      default: 'general_fitness',
    },
    level:         { type: String, enum: ['beginner','intermediate','advanced'], default: 'beginner' },
    durationWeeks: { type: Number, default: 4 },
    daysPerWeek:   { type: Number, default: 3 },
    description:   { type: String, default: '' },
    isTemplate:    { type: Boolean, default: false },
    isGlobal:      { type: Boolean, default: false }, // gym-wide template (admin only)
    active:        { type: Boolean, default: true },
  },
  { timestamps: true }
);

WorkoutPlanSchema.index({ trainerId: 1, isTemplate: 1 });
WorkoutPlanSchema.index({ isGlobal: 1, isTemplate: 1 });

module.exports = mongoose.model('WorkoutPlan', WorkoutPlanSchema);
