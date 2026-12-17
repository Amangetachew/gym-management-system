const mongoose = require('mongoose');

// Links a trainer (User) to a member. A member can have one active trainer.
const TrainerAssignmentSchema = new mongoose.Schema(
  {
    trainerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    memberId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    branchId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    startDate: { type: Date, required: true },
    endDate:   { type: Date },
    status:    { type: String, enum: ['active', 'ended'], default: 'active' },
    notes:     { type: String, default: '' },
  },
  { timestamps: true }
);

TrainerAssignmentSchema.index({ trainerId: 1, status: 1 });
TrainerAssignmentSchema.index({ memberId: 1, status: 1 });
TrainerAssignmentSchema.index({ branchId: 1, trainerId: 1 });

module.exports = mongoose.model('TrainerAssignment', TrainerAssignmentSchema);
