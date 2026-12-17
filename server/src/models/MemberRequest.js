const mongoose = require('mongoose');

// Member self-service requests that require staff action.
const MemberRequestSchema = new mongoose.Schema(
  {
    memberId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    branchId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    type: {
      type: String,
      enum: ['renewal', 'freeze', 'package', 'session', 'cancel_session', 'reschedule_session', 'other'],
      required: true,
    },
    payload:      { type: mongoose.Schema.Types.Mixed, default: {} }, // e.g. {planId}, {sessionId, newStart}
    note:         { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'completed', 'cancelled'],
      default: 'pending',
    },
    handledBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    handledAt:    { type: Date },
    responseNote: { type: String, default: '' },
  },
  { timestamps: true }
);

MemberRequestSchema.index({ branchId: 1, status: 1, createdAt: -1 }); // reception inbox
MemberRequestSchema.index({ memberId: 1, createdAt: -1 });

module.exports = mongoose.model('MemberRequest', MemberRequestSchema);
