const mongoose = require('mongoose');

// Private trainer-only notes — never shown in member portal.
const TrainerNoteSchema = new mongoose.Schema(
  {
    memberId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    trainerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User',   required: true },
    note:      { type: String, required: true },
    tag: {
      type: String,
      enum: ['general','injury','motivation','nutrition','progress','other'],
      default: 'general',
    },
  },
  { timestamps: true }
);

TrainerNoteSchema.index({ memberId: 1, createdAt: -1 });
TrainerNoteSchema.index({ trainerId: 1, createdAt: -1 });

module.exports = mongoose.model('TrainerNote', TrainerNoteSchema);
