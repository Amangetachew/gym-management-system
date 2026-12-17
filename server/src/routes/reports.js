const router = require('express').Router();
const { Member, Subscription, Payment, Attendance, Branch, Plan, User } = require('../models');
const { requireAuth, requireRole, resolveBranch } = require('../middleware/auth');
const { assert } = require('../utils/validate');
const { today, monthStart, isoDay } = require('../utils/dates');
const { toNum } = require('../utils/money');

async function moneyTotals({ branchId, from, to, extra = {} }) {
  const match = { branchId, type: 'payment', paidAt: { $gte: from, $lte: to }, ...extra };
  const rows = await Payment.aggregate([{ $match: match }, { $group: { _id: '$method', total: { $sum: { $toDouble: '$amount' } }, count: { $sum: 1 } } }]);
  const out = { cash: 0, transfer: 0, total: 0, count: 0 };
  for (const r of rows) {
    out[r._id] = r.total;
    out.total += r.total;
    out.count += r.count;
  }
  return out;
}

/** GET /api/reports/dashboard?branchId= — FR-RPT-01..03, AC-12. */
router.get('/dashboard', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    const now = today();
    const mStart = monthStart(now);
    const dayEnd = new Date(now.getTime() + 86400000 - 1);
    const monthEnd = new Date(new Date(now.getUTCFullYear(), now.getUTCMonth() + 1, 1).getTime() - 1);

    async function kpisFor(bId) {
      const [activeMembers, frozenMembers, newThisMonth, expiringSoon, expiredThisMonth, todayCheckins, incomeToday, incomeMonth] = await Promise.all([
        Member.countDocuments({ branchId: bId, active: true, currentStatus: { $in: ['active', 'expiring_soon'] } }),
        Member.countDocuments({ branchId: bId, active: true, currentStatus: 'frozen' }),
        Member.countDocuments({ branchId: bId, joinDate: { $gte: mStart, $lte: monthEnd } }),
        Member.countDocuments({ branchId: bId, active: true, currentStatus: 'expiring_soon' }),
        Subscription.countDocuments({ branchId: bId, status: 'expired', endDate: { $gte: mStart, $lte: monthEnd } }),
        Attendance.countDocuments({ branchId: bId, businessDate: now, result: { $in: ['allowed', 'exception'] } }),
        moneyTotals({ branchId: bId, from: now, to: dayEnd }),
        moneyTotals({ branchId: bId, from: mStart, to: monthEnd }),
      ]);
      return { branchId: bId, activeMembers, frozenMembers, newThisMonth, expiringSoon, expiredThisMonth, todayCheckins, incomeToday, incomeMonth };
    }

    if (!all) {
      return res.json({ scope: 'branch', kpi: await kpisFor(branchId), branches: [] });
    }
    // Owner: both branches + combined side by side (FR-RPT-02, AC-12).
    const branches = await Branch.find({ active: true });
    // Run all branches in parallel instead of sequentially
    const perRaw = await Promise.all(branches.map(async (b) => {
      const k = await kpisFor(b._id);
      return { branch: { id: b._id, name: b.name, code: b.code }, kpi: k };
    }));
    const per = perRaw;
    let combined = { activeMembers: 0, frozenMembers: 0, newThisMonth: 0, expiringSoon: 0, expiredThisMonth: 0, todayCheckins: 0, incomeToday: { cash: 0, transfer: 0, total: 0, count: 0 }, incomeMonth: { cash: 0, transfer: 0, total: 0, count: 0 } };
    for (const { kpi: k } of per) {
      for (const key of ['activeMembers', 'frozenMembers', 'newThisMonth', 'expiringSoon', 'expiredThisMonth', 'todayCheckins']) combined[key] += k[key];
      for (const key of ['incomeToday', 'incomeMonth']) {
        combined[key].cash += k[key].cash; combined[key].transfer += k[key].transfer;
        combined[key].total += k[key].total; combined[key].count += k[key].count;
      }
    }
    res.json({ scope: 'all', kpi: combined, branches: per });
  } catch (err) {
    next(err);
  }
});

/** GET /api/reports/income?from&to&branchId&method&planId&staffId&format=csv — FR-RPT-04. */
router.get('/income', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    assert(!all, 403, 'Choose a branch for the income report'); // reports are per branch or both? FR-RPT-04 filter includes branch; allow both via branchId param loop
    const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : monthStart(today());
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();

    const filter = { branchId, type: 'payment', paidAt: { $gte: from, $lte: to } };
    if (req.query.method) filter.method = req.query.method;
    if (req.query.staffId) filter.receivedBy = req.query.staffId;
    const payments = await Payment.find(filter)
      .sort({ paidAt: -1 }).limit(5000)
      .populate('memberId', 'fullName memberCode')
      .populate({ path: 'subscriptionId', populate: { path: 'planId', select: 'name' } })
      .lean();

    let rows = payments;
    if (req.query.planId) {
      rows = rows.filter((p) => p.subscriptionId && String(p.subscriptionId.planId?._id || p.subscriptionId.planId) === String(req.query.planId));
    }
    const totals = { gross: 0, net: 0, discounts: 0, voided: 0, voidedCount: 0, cash: 0, transfer: 0 };
    for (const p of rows) {
      const amt = toNum(p.amount);
      if (p.voided) { totals.voided += amt; totals.voidedCount += 1; continue; }
      totals.net += amt;
      if (p.subscriptionId) totals.discounts += toNum(p.subscriptionId.discountAmount);
      if (p.method === 'cash') totals.cash += amt; else totals.transfer += amt;
      totals.gross += amt + (p.subscriptionId ? toNum(p.subscriptionId.discountAmount) : 0);
    }
    for (const k of Object.keys(totals)) totals[k] = Math.round(totals[k] * 100) / 100;

    if (req.query.format === 'csv') {
      const head = 'Receipt no,Date,Member,Plan,Amount,Method,Reference,Staff,Voided\n';
      const body = rows.map((p) => [
        p.receiptNo || '', new Date(p.paidAt).toISOString(), `"${p.memberId?.fullName || ''}"`,
        `"${p.subscriptionId?.planName || ''}"`, toNum(p.amount).toFixed(2), p.method, p.transferReference || '',
        `"${p.receivedByName || ''}"`, p.voided ? 'yes' : 'no',
      ].join(',')).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(head + body);
    }
    res.json({ from: isoDay(from), to: isoDay(to), totals, rows: rows.slice(0, 1000), rowCount: rows.length });
  } catch (err) {
    next(err);
  }
});

/** GET /api/reports/members?from&to&branchId — counts for a period (FR-RPT-05). */
router.get('/members', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    assert(!all, 403, 'Receptionists see their own branch only; owners choose a branch');
    const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : monthStart(today());
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();
    const [newMembers, active, expiringSoon, frozen, expired] = await Promise.all([
      Member.countDocuments({ branchId, joinDate: { $gte: from, $lte: to } }),
      Member.countDocuments({ branchId, active: true, currentStatus: 'active' }),
      Member.countDocuments({ branchId, active: true, currentStatus: 'expiring_soon' }),
      Member.countDocuments({ branchId, active: true, currentStatus: 'frozen' }),
      Member.countDocuments({ branchId, currentStatus: 'expired' }),
    ]);
    res.json({ from: isoDay(from), to: isoDay(to), counts: { newMembers, active, expiringSoon, frozen, expired } });
  } catch (err) {
    next(err);
  }
});

/** GET /api/reports/plan-sales?from&to&branchId — how many of each plan sold (FR-RPT-08). */
router.get('/plan-sales', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    assert(!all, 403, 'Choose a branch');
    const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : monthStart(today());
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();
    const rows = await Subscription.aggregate([
      { $match: { branchId, createdAt: { $gte: from, $lte: to }, status: { $ne: 'cancelled' } } },
      { $group: { _id: '$planName', sold: { $sum: 1 }, revenue: { $sum: { $toDouble: '$finalPrice' } }, discounts: { $sum: { $toDouble: '$discountAmount' } } } },
      { $sort: { sold: -1 } },
    ]);
    res.json({ from: isoDay(from), to: isoDay(to), rows: rows.map((r) => ({ plan: r._id, sold: r.sold, revenue: Math.round(r.revenue * 100) / 100, discounts: Math.round(r.discounts * 100) / 100 })) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/reports/expiring?status=expiring|expired&branchId — call list (FR-RPT-06). */
router.get('/expiring', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    const filter = { active: true };
    if (!all) filter.branchId = branchId;
    else if (req.query.branchId) filter.branchId = req.query.branchId;
    filter.currentStatus = req.query.status === 'expired' ? 'expired' : 'expiring_soon';
    const members = await Member.find(filter).sort({ membershipEndDate: 1 }).limit(1000)
      .populate('currentSubscriptionId', 'planName endDate')
      .populate('branchId', 'name code')
      .lean();
    if (req.query.format === 'csv') {
      const head = 'Name,Phone,Member code,Plan,End date,Branch\n';
      const body = members.map((m) => [
        `"${m.fullName}"`, m.phone, m.memberCode,
        `"${m.currentSubscriptionId?.planName || ''}"`,
        m.membershipEndDate ? isoDay(m.membershipEndDate) : '', `"${m.branchId?.name || ''}"`,
      ].join(',')).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(head + body);
    }
    res.json({ members, count: members.length });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
