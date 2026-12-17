/**
 * Check-in decision engine (SRS 3.9, BR-05). Pure function + DB wrapper so
 * the rules are unit-testable (NFR-14).
 */
const { Attendance, Member, Subscription, Freeze, Branch, User } = require('../models');
const { today, diffDays, isoDay } = require('../utils/dates');

/**
 * Decide entry for one scan. All inputs plain data; returns:
 * { result: 'allowed'|'refused'|'duplicate'|'exception', color, reason, member, subscription }
 * Colors: green (allowed), orange (allowed, ends soon), red (refused).
 */
function decideCheckIn({ member, isOtherBranch, subs, freezes, settings, lastAllowedAt, now }) {
  const day = now ? new Date(now) : today();
  const expiringDays = (settings && settings.expiringSoonDays) || 7;

  const refused = (reason) => ({ result: 'refused', color: 'red', reason });
  const allowed = (extra = {}) => ({ result: 'allowed', color: 'green', reason: '', ...extra });

  if (!member) return refused('Member not found');
  if (isOtherBranch) return refused('This card belongs to another branch');
  if (member.active === false) return refused('Member is deactivated');

  // FR-CHK-10 duplicate window
  if (lastAllowedAt) {
    const minutes = ((now ? now.getTime() : Date.now()) - new Date(lastAllowedAt).getTime()) / 60000;
    if (minutes < ((settings && settings.checkinRepeatMinutes) || 5)) {
      return {
        result: 'duplicate',
        color: 'orange',
        reason: `Already checked in at ${new Date(lastAllowedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`,
      };
    }
  }

  const covering = subs
    .filter((s) => s.status !== 'cancelled' && s.startDate <= day && s.endDate >= day)
    .sort((a, b) => (a.endDate < b.endDate ? 1 : -1));

  const freezeBySub = {};
  for (const f of freezes || []) {
    if (!f.actualEndDate && f.startDate <= day && (!f.plannedEndDate || f.plannedEndDate >= day)) {
      freezeBySub[String(f.subscriptionId)] = f;
    }
  }

  if (covering.length === 0) {
    // No subscription covers today: expired or none.
    const latest = subs
      .filter((s) => s.status !== 'cancelled')
      .sort((a, b) => (a.endDate < b.endDate ? 1 : -1))[0];
    if (latest && latest.endDate < day) {
      return refused(`Membership expired on ${new Date(latest.endDate).toISOString().slice(0, 10)}`);
    }
    return refused('No active membership. Please sell a subscription first.');
  }

  const sub = covering[0];
  const freeze = freezeBySub[String(sub._id)];
  if (freeze) {
    const end = freeze.plannedEndDate
      ? new Date(freeze.plannedEndDate).toISOString().slice(0, 10)
      : 'a staff-set date';
    return refused(`Membership is frozen until ${end}`);
  }

  const daysLeft = diffDays(day, sub.endDate) + 1;
  if (daysLeft <= expiringDays) {
    return allowed({ result: 'allowed', color: 'orange', reason: `Membership ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`, subscription: sub });
  }
  return allowed({ subscription: sub, daysLeft });
}

/** DB wrapper used by the check-in route. */
async function performCheckIn({ code, staffUser, branchId, allowException = false }) {
  const branch = await Branch.findById(branchId);
  const settings = branch ? branch.settings : {};
  const now = new Date();
  const businessDate = today();

  const member = await Member.findOne({ memberCode: code.trim().toUpperCase() });
  const isOtherBranch = !!member && String(member.branchId) !== String(branchId);

  let subs = [];
  let freezes = [];
  if (member) {
    subs = await Subscription.find({ memberId: member._id }).lean();
    freezes = await Freeze.find({ memberId: member._id }).lean();
  }

  const lastAllowed = await Attendance.findOne({
    memberId: member ? member._id : undefined,
    result: { $in: ['allowed', 'exception'] },
    scannedAt: { $gte: new Date(now.getTime() - ((settings.checkinRepeatMinutes || 5) + 1) * 60000) },
  }).sort({ scannedAt: -1 });

  const decision = decideCheckIn({
    member,
    isOtherBranch,
    subs,
    freezes,
    settings,
    lastAllowedAt: lastAllowed ? lastAllowed.scannedAt : null,
    now,
  });

  // Owner exception (FR-CHK-11): allow a refused member in, logged.
  let result = decision.result;
  if (allowException && decision.result === 'refused' && member && !isOtherBranch && staffUser.role === 'owner') {
    result = 'exception';
    decision.reason = decision.reason ? `Owner exception: ${decision.reason}` : 'Owner exception';
  }

  await Attendance.create({
    branchId,
    memberId: member ? member._id : undefined,
    memberCode: code.trim().toUpperCase(),
    staffId: staffUser._id,
    result,
    reason: decision.reason,
    scannedAt: now,
    businessDate,
  });

  return {
    decision,
    member: member && !isOtherBranch
      ? await Member.findById(member._id).populate({ path: 'currentSubscriptionId' }).lean()
      : null,
  };
}

module.exports = { decideCheckIn, performCheckIn, isoDay, diffDays };
