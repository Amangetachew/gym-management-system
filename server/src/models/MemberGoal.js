const mongoose = require('mongoose');

const MemberGoalSchema = new mongoose.Schema(
  {
    memberId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    trainerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    goalType: {
      type: String,
      enum: ['weight_loss','muscle_gain','endurance','strength','rehab','general_fitness','other'],
      required: true,
    },
    targetValue:  { type: String, default: '' }, // e.g. '75 kg'
    targetDate:   { type: Date },
    motivation:   { type: String, default: '' },
    status:       { type: String, enum: ['active','achieved','paused','cancelled'], default: 'active' },
  },
  { timestamps: true }
);

MemberGoalSchema.index({ memberId: 1 });

module.exports = mongoose.model('MemberGoal', MemberGoalSchema);
