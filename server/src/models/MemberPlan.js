const mongoose = require('mongoose');

// ── Snapshot sub-schemas ────────────────────────────────────────────────────
// When a plan is assigned, its full structure is deep-copied here so later
// edits to the template never silently change what a member is following.
const SnapshotExerciseSchema = new mongoose.Schema({
  _id:          { type: mongoose.Schema.Types.ObjectId, default: () => new mongoose.Types.ObjectId() },
  exerciseId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise' },
  exerciseName: { type: String, default: '' },   // denormalised for reads
  mediaUrl:     { type: String, default: '' },
  orderIndex:   { type: Number, default: 0 },
  groupId:      { type: String, default: '' },
  sets:         { type: Number, default: 3 },
  reps:         { type: String, default: '10' },
  restSeconds:  { type: Number, default: 60 },
  weight:       { type: String, default: '' },
  tempo:        { type: String, default: '' },
  rpe:          { type: Number },
  notes:        { type: String, default: '' },
}, { _id: false });

const SnapshotDaySchema = new mongoose.Schema({
  _id:        { type: mongoose.Schema.Types.ObjectId, default: () => new mongoose.Types.ObjectId() },
  dayNumber:  { type: Number },
  title:      { type: String, default: '' },
  isRest:     { type: Boolean, default: false },
  notes:      { type: String, default: '' },
  exercises:  [SnapshotExerciseSchema],
}, { _id: false });

// ── MemberPlan ──────────────────────────────────────────────────────────────
const MemberPlanSchema = new mongoose.Schema(
  {
    memberId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Member',      required: true },
    planId:     { type: mongoose.Schema.Types.ObjectId, ref: 'WorkoutPlan', required: true },
    trainerId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User',        required: true },
    startDate:  { type: Date, required: true },
    endDate:    { type: Date },
    status:     { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active' },
    notes:      { type: String, default: '' },
    // Deep copy of the plan at assignment time (A7 — plan snapshot fix).
    // The member portal reads ONLY this snapshot; template edits don't affect live plans.
    snapshot: {
      name:          { type: String, default: '' },
      goal:          { type: String, default: '' },
      level:         { type: String, default: '' },
      durationWeeks: { type: Number, default: 0 },
      daysPerWeek:   { type: Number, default: 0 },
      description:   { type: String, default: '' },
      days:          [SnapshotDaySchema],
    },
  },
  { timestamps: true }
);

MemberPlanSchema.index({ memberId: 1, status: 1 });
MemberPlanSchema.index({ trainerId: 1, status: 1 });
MemberPlanSchema.index({ planId: 1 });

module.exports = mongoose.model('MemberPlan', MemberPlanSchema);
