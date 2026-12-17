/**
 * Subscription business rules (SRS 3.5, 3.6, BR-01..BR-06, BR-13).
 * Status is always computed from dates and freezes, never typed by hand.
 */
const { Subscription, Freeze, Member } = require('../models');
const { today, parseDate, addDays, diffDays, endAfterMonths, isSameOrBefore } = require('../utils/dates');
const { toDecimal, toStr, toNum } = require('../utils/money');
const { ApiError } = require('../utils/validate');

/** Status of one subscription on a given day, from its dates + active freeze. */
function computeStatus(sub, activeFreeze, onDate) {
  const day = onDate || today();
  if (sub.status === 'cancelled') return 'cancelled';
  if (activeFreeze) return 'frozen';
  if (isSameOrBefore(day, sub.endDate) && isSameOrBefore(sub.startDate, day)) return 'active';
  if (day < sub.startDate) return 'scheduled';
  return 'expired';
}

/** Is a freeze covering `day`? Freeze covers start..plannedEnd inclusive; open-ended freezes cover from start. */
function freezeCovering(freeze, day) {
  if (!freeze || freeze.actualEndDate) return null;
  const s = freeze.startDate;
  if (day < s) return null;
  if (freeze.plannedEndDate && day > freeze.plannedEndDate) return null;
  return freeze;
}

/**
 * Member-level status used for filters (FR-MEM-09):
 * none | active | expiring_soon | frozen | expired
 */
function memberStatusFromData({ subs, freezes, expiringSoonDays }, onDate) {
  const day = onDate || today();
  if (!subs || subs.length === 0) return 'none';
  const byId = Object.fromEntries(subs.map((s) => [String(s._id), s]));
  const activeFreezeBySub = {};
  for (const f of freezes || []) {
    const cover = freezeCovering(f, day);
    if (cover) activeFreezeBySub[String(f.subscriptionId)] = cover;
  }
  // Best = the subscription that covers today (active/frozen), else the most recent by endDate.
  const covering = subs
    .filter((s) => s.status !== 'cancelled' && isSameOrBefore(s.startDate, day) && isSameOrBefore(day, s.endDate))
    .sort((a, b) => (a.endDate < b.endDate ? 1 : -1));
  let best = covering[0];
  if (!best) {
    best = subs.filter((s) => s.status !== 'cancelled').sort((a, b) => (a.endDate < b.endDate ? 1 : -1))[0];
    if (!best) return 'none';
    if (day < best.startDate) return 'scheduled_active_none';
    return 'expired';
  }
  const status = computeStatus(byId[String(best._id)] || best, activeFreezeBySub[String(best._id)], day);
  if (status === 'frozen') return 'frozen';
  if (status === 'active') {
    const left = diffDays(day, best.endDate) + 1; // days incl. today
    return left <= (expiringSoonDays || 7) ? 'expiring_soon' : 'active';
  }
  return 'expired';
}

/** Persisted refresh: recompute status of a subscription and its member. */
async function refreshSubscription(sub) {
  const freeze = await Freeze.findOne({
    subscriptionId: sub._id,
    actualEndDate: null,
    startDate: { $lte: today() },
    $or: [{ plannedEndDate: null }, { plannedEndDate: { $gte: today() } }],
  });
  const status = computeStatus(sub, freeze);
  if (sub.status !== status) {
    sub.status = status;
    await sub.save();
  }
  await refreshMember(sub.memberId);
  return sub;
}

/** Recompute the denormalised member status (fast filters, FR-MEM-09). */
async function refreshMember(memberId) {
  const member = await Member.findById(memberId);
  if (!member) return null;
  const subs = await Subscription.find({ memberId }).lean();
  const freezes = await Freeze.find({ memberId }).lean();
  const Branch = require('../models/Branch');
  const branch = await Branch.findById(member.branchId).select('settings');
  const expiringSoonDays = branch?.settings?.expiringSoonDays || 7;
  const status = memberStatusFromData({ subs, freezes, expiringSoonDays });
  const map = { none: 'none', expired: 'expired', frozen: 'frozen', active: 'active', expiring_soon: 'expiring_soon' };
  member.currentStatus = map[status] || 'none';
  const best = subs
    .filter((s) => s.status !== 'cancelled')
    .sort((a, b) => (a.endDate < b.endDate ? 1 : -1))[0];
  member.currentSubscriptionId = best ? best._id : null;
  member.membershipEndDate = best ? best.endDate : null;
  await member.save();
  return member;
}

/** BR-03: no two subscriptions (not cancelled) may cover the same day. */
async function assertNoOverlap(memberId, start, end, excludeId) {
  const clash = await Subscription.findOne({
    memberId,
    status: { $ne: 'cancelled' },
    _id: excludeId ? { $ne: excludeId } : undefined,
    startDate: { $lte: end },
    endDate: { $gte: start },
  });
  if (clash) {
    throw new ApiError(409, `Overlaps an existing subscription (${clash.planName}, ${iso(clash.startDate)} to ${iso(clash.endDate)}). Renewals continue after it (FR-SUB-07).`);
  }
}

/** FR-SUB-03/04: while active, a renewal starts the day after the current end. */
function effectiveRenewalStart(chosenStart, currentSub) {
  if (!currentSub) return chosenStart;
  if (currentSub.status === 'expired' || currentSub.status === 'cancelled') return chosenStart;
  const dayAfter = addDays(currentSub.endDate, 1);
  if (chosenStart <= currentSub.endDate) return dayAfter;
  return chosenStart;
}

/** Discount maths (FR-DSC). Returns {discountAmount, finalPrice} as Decimal128s. */
function computeDiscount({ listPrice, discountType, discountValue }) {
  const list = toNum(listPrice);
  let amount = 0;
  let percent = 0;
  if (discountType === 'percent') {
    percent = Number(discountValue) || 0;
    if (percent < 0 || percent > 100) throw new ApiError(400, 'Discount percent must be between 0 and 100');
    amount = Math.round(((list * percent) / 100) * 100) / 100;
  } else if (discountType === 'amount') {
    amount = Math.round((Number(discountValue) || 0) * 100) / 100;
    if (amount > list) throw new ApiError(400, 'Discount cannot exceed the plan price');
    percent = list > 0 ? Math.round((amount / list) * 10000) / 100 : 0;
  }
  const final = Math.max(0, Math.round((list - amount) * 100) / 100);
  return {
    discountAmount: toDecimal(amount),
    finalPrice: toDecimal(final),
    percent,
  };
}

/** End a freeze: extend subscription end by days actually frozen (FR-FRZ-03/04). */
function frozenDays(freeze, actualEnd) {
  // Freeze covers start..plannedEnd inclusive. actualEnd = first day the member is back.
  if (freeze.plannedEndDate) return Math.max(0, diffDays(freeze.startDate, addDays(actualEnd, -1)) + 1);
  return Math.max(0, diffDays(freeze.startDate, actualEnd));
}

function iso(d) {
  return d ? new Date(d).toISOString().slice(0, 10) : '';
}

module.exports = {
  computeStatus,
  freezeCovering,
  memberStatusFromData,
  refreshSubscription,
  refreshMember,
  assertNoOverlap,
  effectiveRenewalStart,
  computeDiscount,
  frozenDays,
  parseDate,
  endAfterMonths,
};
