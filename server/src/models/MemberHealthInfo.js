const mongoose = require('mongoose');

// Sensitive — audit-logged on every read/write.
const MemberHealthInfoSchema = new mongoose.Schema(
  {
    memberId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true, unique: true },
    conditions:  { type: String, default: '' },   // chronic conditions
    injuries:    { type: String, default: '' },
    allergies:   { type: String, default: '' },
    medications: { type: String, default: '' },
    parqAnswers: { type: mongoose.Schema.Types.Mixed, default: {} }, // { q1: true, q2: false, … }
    doctorClearance: { type: Boolean, default: false },
    redFlags:    { type: String, default: '' },   // summary shown highlighted
    updatedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MemberHealthInfo', MemberHealthInfoSchema);
