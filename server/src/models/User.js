const mongoose = require('mongoose');

// Login accounts: Owner, Receptionist, Trainer, Member (FR-AUTH-02).
// A login can be linked to more than one member record (same person at both
// gyms signs in once and switches gym) - Phase 2 preparation, addendum 2.3 #2.
const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['owner', 'receptionist', 'trainer', 'member'], required: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' }, // null for owner
    // Portal: memberId links this login account to a Member record (role=member only)
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', sparse: true },
    memberLinks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Member' }], // legacy/phase-2
    language: { type: String, default: 'en' },
    // Notification preferences (portal members can mute channels)
    notifPrefs: {
      email: { type: Boolean, default: true },
      sms:   { type: Boolean, default: false },
      push:  { type: Boolean, default: true },
    },
    active: { type: Boolean, default: true }, // FR-AUTH-09
    mustChangePassword: { type: Boolean, default: false }, // FR-AUTH-06 temporary password
    failedAttempts: { type: Number, default: 0 }, // FR-AUTH-07 lockout
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date },
    lastSeenAt: { type: Date },
  },
  { timestamps: true }
);

UserSchema.index({ phone: 1 }, { sparse: true });
UserSchema.index({ email: 1 }, { sparse: true });
UserSchema.index({ memberId: 1 }, { sparse: true, unique: true }); // one portal account per member
UserSchema.index({ role: 1, active: 1 });
UserSchema.index({ branchId: 1, role: 1, active: 1 });

module.exports = mongoose.model('User', UserSchema);
