const mongoose = require('mongoose');

const SessionSchema = new mongoose.Schema(
  {
    branchId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    trainerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User',   required: true },
    memberId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Member' }, // null = group/blocked
    type: {
      type: String,
      enum: ['personal', 'group', 'assessment', 'blocked'],
      default: 'personal',
    },
    title:       { type: String, default: '' }, // for group classes / blocked time
    startAt:     { type: Date, required: true },
    endAt:       { type: Date, required: true },
    location:    { type: String, default: '' },
    notes:       { type: String, default: '' },
    status: {
      type: String,
      enum: ['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'],
      default: 'scheduled',
    },
    cancelReason:  { type: String, default: '' },
    recurrenceId:  { type: mongoose.Schema.Types.ObjectId }, // groups recurring sessions
    recurrenceRule:{ type: String, default: '' }, // e.g. 'WEEKLY:MON,WED,FRI:8'
    completedAt:   { type: Date },
    completedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

SessionSchema.index({ trainerId: 1, startAt: 1 });
SessionSchema.index({ memberId: 1, startAt: 1 });
SessionSchema.index({ branchId: 1, startAt: 1 });
SessionSchema.index({ recurrenceId: 1 });

module.exports = mongoose.model('Session', SessionSchema);
