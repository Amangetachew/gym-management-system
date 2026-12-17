const mongoose = require('mongoose');

// Weekly recurring availability per trainer (Mon=1 … Sun=7)
const TrainerAvailabilitySchema = new mongoose.Schema(
  {
    trainerId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    weekday:      { type: Number, min: 1, max: 7, required: true }, // 1=Mon
    startTime:    { type: String, required: true }, // 'HH:mm' e.g. '06:00'
    endTime:      { type: String, required: true },
    slotMinutes:  { type: Number, default: 60 },
    bufferMinutes:{ type: Number, default: 10 },
  },
  { timestamps: true }
);

TrainerAvailabilitySchema.index({ trainerId: 1, weekday: 1 });

module.exports = mongoose.model('TrainerAvailability', TrainerAvailabilitySchema);
