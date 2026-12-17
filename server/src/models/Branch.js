const mongoose = require('mongoose');

// A gym. All other business records belong to exactly one branch (FR-BR-02).
// Settings hold the owner-configurable rules (FR-SET-01/02).
const SettingSchema = new mongoose.Schema(
  {
    gymName: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    openingHours: { type: String, default: '' },
    receiptFooter: { type: String, default: 'Thank you. Please keep this receipt.' },
    expiringSoonDays: { type: Number, default: 7 }, // FR-SUB-05 / FR-NOT-02
    freezeMinDays: { type: Number, default: 7 }, // FR-FRZ-05
    freezeMaxDays: { type: Number, default: 30 },
    receptionistMaxDiscountPct: { type: Number, default: 10 }, // FR-DSC-02
    sessionTimeoutMinutes: { type: Number, default: 30 }, // FR-AUTH-08
    checkinRepeatMinutes: { type: Number, default: 5 }, // FR-CHK-10
    // Member portal settings
    memberSessionTimeoutMinutes: { type: Number, default: 1440 }, // 24 hours
    lateCancelHours:              { type: Number, default: 12 },
    noShowConsumesCredit:         { type: Boolean, default: true },
    packageExpiringSoonDays:      { type: Number, default: 7 },
    lowCreditThreshold:           { type: Number, default: 2 },
    requireActiveMembershipForSessions: { type: Boolean, default: true },
    allowSessionsWithoutPackage:  { type: Boolean, default: true },
    workoutLogBackfillDays:       { type: Number, default: 2 }, // MP-03
  },
  { _id: false }
);

const BranchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true }, // G1, G2
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    active: { type: Boolean, default: true },
    settings: { type: SettingSchema, default: () => ({}) },
  },
  { timestamps: true }
);

BranchSchema.index({ code: 1 }, { unique: true });

module.exports = mongoose.model('Branch', BranchSchema);
