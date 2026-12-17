const mongoose = require('mongoose');

const MeasurementSchema = new mongoose.Schema(
  {
    memberId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    branchId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
    date:        { type: Date, required: true },
    weightKg:    { type: Number },
    bodyFatPct:  { type: Number },
    chestCm:     { type: Number },
    waistCm:     { type: Number },
    hipsCm:      { type: Number },
    armCm:       { type: Number },
    thighCm:     { type: Number },
    photoUrls:   [{ type: String }],
    notes:       { type: String, default: '' },
    source:      { type: String, enum: ['trainer', 'member'], default: 'trainer' },
    recordedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

MeasurementSchema.index({ memberId: 1, date: -1 });

module.exports = mongoose.model('Measurement', MeasurementSchema);
