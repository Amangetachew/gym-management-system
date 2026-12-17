const mongoose = require('mongoose');

// Sequential, never-reused counters: member codes (G1-000123) and receipt
// numbers (R-G1-2026-000045) per branch and year (FR-MEM-02, FR-PAY-03, BR-10).
const CounterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // e.g. 'member:<branchId>' or 'receipt:<branchId>:2026'
  seq: { type: Number, default: 0 },
});

CounterSchema.statics.next = async function (key, session) {
  const c = await this.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return c.seq;
};

module.exports = mongoose.model('Counter', CounterSchema);
