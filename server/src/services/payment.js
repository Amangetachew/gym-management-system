/**
 * Payment rules (SRS 3.8): sequential receipt numbers per branch/year
 * (BR-10), transfer reference required (BR-08), void-only corrections
 * (FR-PAY-05, BR-09) with a reversing record.
 */
const { Counter, Payment, User } = require('../models');
const { toDecimal, toStr } = require('../utils/money');

async function nextReceiptNo(branch, session) {
  const year = new Date().getFullYear();
  const seq = await Counter.next(`receipt:${branch._id}:${year}`, session);
  return `R-${branch.code}-${year}-${String(seq).padStart(6, '0')}`;
}

/** Validate + normalise payment input. Throws ApiError on rule breach. */
function validatePaymentInput({ amount, method, transferReference, category, categoryNote }, { requireRef = true } = {}) {
  const { ApiError } = require('../utils/validate');
  const amt = toDecimal(amount, { allowZero: false });
  if (!['cash', 'transfer'].includes(method)) throw new ApiError(400, 'Payment method must be cash or transfer');
  if (method === 'transfer') {
    if (requireRef && !(transferReference || '').trim()) {
      throw new ApiError(400, 'Transfer reference number is required (AC-03, BR-08)');
    }
  }
  const cat = category || 'subscription';
  if (!['subscription', 'pt_package', 'locker_fee', 'locker_deposit', 'other'].includes(cat)) {
    throw new ApiError(400, 'Invalid payment category');
  }
  if (cat === 'other' && !(categoryNote || '').trim()) {
    throw new ApiError(400, 'A note is required for category "Other"');
  }
  return { amount: amt, method, transferReference: (transferReference || '').trim(), category: cat, categoryNote: (categoryNote || '').trim() };
}

/**
 * Void a payment (Owner only, route-enforced): marks the original voided and
 * creates a reversing record so history stays intact (FR-PAY-05).
 */
async function voidPayment({ payment, user, reason }) {
  const { ApiError } = require('../utils/validate');
  if (payment.type === 'reversal') throw new ApiError(400, 'A reversal record cannot be voided');
  if (payment.voided) throw new ApiError(409, 'Payment is already voided');
  const reversal = await Payment.create({
    branchId: payment.branchId,
    type: 'reversal',
    linkToPaymentId: payment._id,
    memberId: payment.memberId,
    subscriptionId: payment.subscriptionId,
    amount: payment.amount,
    method: payment.method,
    category: payment.category,
    verificationStatus: 'not_required',
    voidedReason: reason,
    receivedBy: user._id,
    receivedByName: user.name,
    paidAt: new Date(),
  });
  payment.voided = true;
  payment.voidedReason = reason;
  payment.voidedBy = user._id;
  payment.voidedAt = new Date();
  await payment.save();
  return reversal;
}

/** Daily till summary for one staff member (FR-PAY-06). */
async function dailySummary({ userId, branchId, dayStart, dayEnd }) {
  const rows = await Payment.aggregate([
    {
      $match: {
        branchId,
        receivedBy: userId,
        paidAt: { $gte: dayStart, $lte: dayEnd },
      },
    },
    {
      $group: {
        _id: { type: '$type', method: '$method', voided: '$voided' },
        total: { $sum: { $toDouble: '$amount' } },
        count: { $sum: 1 },
      },
    },
  ]);
  let cash = 0;
  let transfer = 0;
  let reversals = 0;
  let count = 0;
  for (const r of rows) {
    if (r._id.type === 'reversal') reversals += r.total;
    else if (r._id.voided) continue;
    else if (r._id.method === 'cash') cash += r.total;
    else transfer += r.total;
    if (r._id.type === 'payment' && !r._id.voided) count += r.count;
  }
  return {
    cash: cash.toFixed(2),
    transfer: transfer.toFixed(2),
    reversals: reversals.toFixed(2),
    payments: count,
    net: (cash + transfer - reversals).toFixed(2),
  };
}

module.exports = { nextReceiptNo, validatePaymentInput, voidPayment, dailySummary, toStr };
