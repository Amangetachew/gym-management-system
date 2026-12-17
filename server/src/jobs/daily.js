/**
 * Daily job (SRS 3.10, FR-SUB-06, FR-NOT-02/03):
 *  1. End freezes whose planned end has passed; extend subscription end dates (BR-06).
 *  2. Recompute every subscription + member status from dates (BR-13).
 *  3. Create expiring-soon (7d, 1d) and expired notifications for staff.
 *  4. Create the daily summary notification (expiring in 7 days, with list link).
 *  5. Purge notifications older than 90 days (FR-NOT-06).
 * Runs at 03:00 server time (night, per open issue 18) and on boot.
 */
const cron = require('node-cron');
const { Subscription, Freeze, Member, Notification, Branch, User } = require('../models');
const { today, diffDays, isoDay } = require('../utils/dates');
const { computeStatus, freezeCovering, frozenDays } = require('../services/subscription');
const { notifyUser, notifyBranchRole, notifyOwners } = require('../services/notify');

async function runDailyJob() {
  const day = today();
  const stats = { freezesEnded: 0, statusesChanged: 0, notifications: 0, purged: 0 };

  // 1. End overdue freezes (planned end passed): extend end date by days frozen.
  const overdueFreezes = await Freeze.find({
    actualEndDate: null,
    plannedEndDate: { $ne: null, $lt: day },
  });
  for (const f of overdueFreezes) {
    const sub = await Subscription.findById(f.subscriptionId);
    if (!sub) continue;
    const actualEnd = new Date(f.plannedEndDate.getTime() + 86400000); // first day back
    const days = frozenDays(f, actualEnd);
    f.actualEndDate = actualEnd;
    f.daysApplied = days;
    f.endedEarly = false;
    await f.save();
    sub.endDate = new Date(sub.endDate.getTime() + days * 86400000);
    sub.freezeDaysUsed = (sub.freezeDaysUsed || 0) + days;
    await sub.save();
    stats.freezesEnded += 1;
  }

  // 2. Recompute statuses from dates and freezes (BR-13, FR-SUB-06).
  const subs = await Subscription.find({ status: { $ne: 'cancelled' } });
  const freezesBySub = {};
  for (const f of await Freeze.find({ actualEndDate: null })) {
    freezesBySub[String(f.subscriptionId)] = f;
  }
  for (const sub of subs) {
    const status = computeStatus(sub, freezeCovering(freezesBySub[String(sub._id)], day), day);
    if (sub.status !== status) {
      sub.status = status;
      await sub.save();
      stats.statusesChanged += 1;
    }
  }

  // Refresh denormalised member statuses (exact lists, fast filters).
  const { refreshMember } = require('../services/subscription');
  const members = await Member.find({ active: true }).select('_id');
  for (const m of members) await refreshMember(m._id);

  // 3. Expiry notifications: 7 days before, 1 day before, on expiry day (FR-NOT-02).
  const branchList = await Branch.find();
  for (const branch of branchList) {
    const expDays = branch.settings?.expiringSoonDays || 7;
    const soonLimit = new Date(day.getTime() + expDays * 86400000);
    const subsSoon = await Subscription.find({
      branchId: branch._id, status: { $in: ['active', 'expiring_soon'] },
      endDate: { $gte: day, $lte: soonLimit },
    }).populate('memberId', 'fullName memberCode');
    for (const sub of subsSoon) {
      const left = diffDays(day, sub.endDate) + 1;
      if (left !== 7 && left !== 1) continue; // exactly 7d and 1d alerts
      const key = `expiring:${sub._id}:${left}`;
      const body = `Membership of ${sub.memberId?.fullName || ''} (${sub.memberId?.memberCode || ''}) ends on ${isoDay(sub.endDate)} — ${left} day(s) left.`;
      await notifyBranchRole({ User, branchId: branch._id, roles: ['receptionist'], type: 'expiring_soon', title: 'Membership expiring soon', body, link: `/members/${sub.memberId?._id}`, dedupeKey: key });
      await notifyOwners({ User, type: 'expiring_soon', title: 'Membership expiring soon', body, link: `/members/${sub.memberId?._id}`, dedupeKey: key });
      stats.notifications += 1;
    }
    const expiredToday = await Subscription.find({
      branchId: branch._id, status: 'expired', endDate: { $gte: day, $lt: new Date(day.getTime() + 86400000) },
    }).populate('memberId', 'fullName memberCode phone');
    for (const sub of expiredToday) {
      const key = `expired:${sub._id}:${isoDay(sub.endDate)}`;
      const body = `Membership of ${sub.memberId?.fullName || ''} (${sub.memberId?.memberCode || ''}, ${sub.memberId?.phone || ''}) expired on ${isoDay(sub.endDate)}.`;
      await notifyBranchRole({ User, branchId: branch._id, roles: ['receptionist'], type: 'expired', title: 'Membership expired', body, link: `/members/${sub.memberId?._id}`, dedupeKey: key });
      await notifyOwners({ User, type: 'expired', title: 'Membership expired', body, link: `/members/${sub.memberId?._id}`, dedupeKey: key });
      stats.notifications += 1;
    }

    // 4. Daily summary for receptionists + owner (FR-NOT-03).
    const summaryKey = `daily_summary:${branch._id}:${isoDay(day)}`;
    const summaryBody = `${expiringSoonCount(branch._id, day, expDays)} membership(s) expire in the next ${expDays} days at ${branch.name}. Open Reports > Expiring for phone numbers.`;
    await notifyBranchRole({ User, branchId: branch._id, roles: ['receptionist'], type: 'daily_summary', title: 'Daily summary', body: summaryBody, link: '/reports/expiring', dedupeKey: summaryKey });
    await notifyOwners({ User, type: 'daily_summary', title: `Daily summary — ${branch.name}`, body: summaryBody, link: '/reports/expiring', dedupeKey: summaryKey });
  }

  // 5. Purge notifications older than 90 days (FR-NOT-06).
  const cutoff = new Date(Date.now() - 90 * 86400000);
  const purged = await Notification.deleteMany({ createdAt: { $lt: cutoff } });
  stats.purged = purged.deletedCount || 0;

  console.log(`[daily-job] ${new Date().toISOString()} ${JSON.stringify(stats)}`);
  return stats;
}

async function expiringSoonCount(branchId, day, days) {
  const limit = new Date(day.getTime() + days * 86400000);
  return Subscription.countDocuments({ branchId, status: { $in: ['active', 'expiring_soon'] }, endDate: { $gte: day, $lte: limit } });
}

function start() {
  runDailyJob().catch((e) => console.error('[daily-job] boot run failed:', e.message));
  cron.schedule('0 3 * * *', () => runDailyJob().catch((e) => console.error('[daily-job] failed:', e.message)));
}

module.exports = { start, runDailyJob };
