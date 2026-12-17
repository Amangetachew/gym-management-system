const mongoose = require('mongoose');

// A person registered at one branch. Members are not shared between branches
// (FR-BR-05). Deactivated, never deleted once they have history (FR-MEM-06).
const MemberSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    memberCode: { type: String, required: true }, // G1-000123 (BR-11, never reused)
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true }, // unique within branch (FR-MEM-03)
    idNumber: { type: String, required: true, trim: true },
    photoUrl: { type: String, default: '' },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ['', 'male', 'female'], default: '' },
    emergencyName: { type: String, default: '' },
    emergencyPhone: { type: String, default: '' },
    notes: { type: String, default: '' },
    joinDate: { type: Date, required: true },
    active: { type: Boolean, default: true },
    // Denormalised current state, updated by services + daily job so lists and
    // filters are fast (FR-MEM-09):
    currentStatus: {
      type: String,
      enum: ['none', 'active', 'expiring_soon', 'frozen', 'expired'],
      default: 'none',
      index: true,
    },
    currentSubscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription' },
    membershipEndDate: { type: Date },
    cardReprints: { type: Number, default: 0 }, // FR-MEM-12 logged reprints
    // Portal
    portalEnabled:     { type: Boolean, default: false },
    portalActivatedAt: { type: Date },
  },
  { timestamps: true }
);

MemberSchema.index({ branchId: 1, phone: 1 }, { unique: true });
MemberSchema.index({ branchId: 1, memberCode: 1 }, { unique: true });
MemberSchema.index({ branchId: 1, currentStatus: 1, membershipEndDate: 1 }); // expiry report
MemberSchema.index({ fullName: 'text', phone: 'text', idNumber: 'text', memberCode: 'text' });

module.exports = mongoose.model('Member', MemberSchema);
