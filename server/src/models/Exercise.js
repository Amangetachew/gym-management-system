const mongoose = require('mongoose');

const ExerciseSchema = new mongoose.Schema(
  {
    name:          { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['strength','cardio','mobility','stretching','hiit','other'],
      required: true,
    },
    primaryMuscle: { type: String, default: '' },
    secondaryMuscles: [{ type: String }],
    equipment: {
      type: String,
      enum: ['barbell','dumbbell','machine','cable','bodyweight','resistance_band','kettlebell','other','none'],
      default: 'none',
    },
    difficulty: { type: String, enum: ['beginner','intermediate','advanced'], default: 'beginner' },
    instructions: { type: String, default: '' },
    tips:          { type: String, default: '' }, // common mistakes / safety
    mediaUrl:      { type: String, default: '' }, // image, GIF or YouTube link
    isGlobal:      { type: Boolean, default: false }, // admin-added shared exercises
    createdBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    active:        { type: Boolean, default: true },
  },
  { timestamps: true }
);

ExerciseSchema.index({ name: 'text' });
ExerciseSchema.index({ category: 1, difficulty: 1 });
ExerciseSchema.index({ isGlobal: 1, active: 1 });
ExerciseSchema.index({ createdBy: 1 });

module.exports = mongoose.model('Exercise', ExerciseSchema);
