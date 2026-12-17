const mongoose = require('mongoose');

// Member's actual performance for one exercise in one session.
const WorkoutLogSchema = new mongoose.Schema(
  {
    memberPlanId:    { type: mongoose.Schema.Types.ObjectId, ref: 'MemberPlan',    required: true },
    planExerciseId:  { type: mongoose.Schema.Types.ObjectId, ref: 'PlanExercise',  required: true },
    memberId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Member',        required: true },
    date:            { type: Date, required: true },
    setsDone:        { type: Number },
    repsDone:        { type: String, default: '' },
    weightUsed:      { type: String, default: '' },
    notes:           { type: String, default: '' },
  },
  { timestamps: true }
);

WorkoutLogSchema.index({ memberPlanId: 1, date: -1 });
WorkoutLogSchema.index({ memberId: 1, date: -1 });

module.exports = mongoose.model('WorkoutLog', WorkoutLogSchema);
