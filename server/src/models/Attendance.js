const mongoose = require('mongoose');

// One check-in attempt, allowed or refused (FR-CHK-09). Permanent record.
const AttendanceSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', index: true },
    memberCode: { type: String }, // what was scanned/typed
    staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    result: {
      type: String,
      enum: ['allowed', 'refused', 'duplicate', 'exception'],
      required: true,
      index: true,
    },
    reason: { type: String, default: '' }, // refusal/duplicate reason
    scannedAt: { type: Date, required: true, index: true },
    businessDate: { type: Date, required: true, index: true }, // Addis day, for daily lists
  },
  { timestamps: true }
);

AttendanceSchema.index({ branchId: 1, businessDate: -1 });

module.exports = mongoose.model('Attendance', AttendanceSchema);
