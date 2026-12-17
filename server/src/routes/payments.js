const router = require('express').Router();
const { Payment, Member, Subscription, Branch, User } = require('../models');
const { requireAuth, requireRole, resolveBranch } = require('../middleware/auth');
const { ApiError, assert } = require('../utils/validate');
const { today } = require('../utils/dates');
const { toNum } = require('../utils/money');
const { withTx } = require('../utils/dbTx');
const { logAudit } = require('../services/audit');
const { notifyOwners } = require('../services/notify');
const { voidPayment, dailySummary } = require('../services/payment');

/**
 * GET /api/payments?from&to&branchId&method&memberId&q&format=csv
 * Saved payments are never edited or deleted (FR-PAY-05) — list only.
 */
router.get('/', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    const filter = {};
    if (!all) filter.branchId = branchId;
    else if (req.query.branchId) filter.branchId = req.query.branchId;
    if (req.query.memberId) filter.memberId = req.query.memberId;
    if (req.query.method) filter.method = req.query.method;
    if (req.query.from || req.query.to) {
      filter.paidAt = {};
      if (req.query.from) filter.paidAt.$gte = new Date(`${req.query.from}T00:00:00.000Z`);
      if (req.query.to) filter.paidAt.$lte = new Date(`${req.query.to}T23:59:59.999Z`);
    }
    if (req.query.voided === 'false') filter.voided = false;

    const payments = await Payment.find(filter)
      .sort({ paidAt: -1 })
      .limit(1000)
      .populate('memberId', 'fullName memberCode')
      .populate('subscriptionId', 'planName startDate endDate')
      .lean();

    if (req.query.format === 'csv') {
      const head = 'Receipt no,Date,Member,Code,Plan,Category,List,Discount,Amount,Method,Reference,Received by,Voided\n';
      const body = payments.map((p) => [
        p.receiptNo || '', new Date(p.paidAt).toISOString(), `"${p.memberId?.fullName || ''}"`,
        p.memberId?.memberCode || '', `"${p.subscriptionId ? `${p.subscriptionId.planName} ${new Date(p.subscriptionId.startDate).toISOString().slice(0, 10)}-${new Date(p.subscriptionId.endDate).toISOString().slice(0, 10)}` : ''}"`,
        p.category, p.subscriptionId ? toNum(p.subscriptionId.listPrice ?? 0).toFixed(2) : '', '', toNum(p.amount).toFixed(2),
        p.method, p.transferReference || '', `"${p.receivedByName || ''}"`, p.voided ? 'yes' : 'no',
      ].join(',')).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"');
      return res.send(head + body);
    }
    res.json({ payments, count: payments.length });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/payments/:id/void — Owner only, with reason; creates a reversing
 * record and audit entry (FR-PAY-05, BR-09, AC-09). Notifies the Owner (FR-NOT-04).
 */
router.post('/:id/void', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const payment = await Payment.findById(req.params.id);
    assert(payment, 404, 'Payment not found');
    if (branchId && String(payment.branchId) !== String(branchId)) throw new ApiError(404, 'Payment not found');
    assert((req.body.reason || '').trim(), 400, 'A void reason is required (FR-PAY-05)');

    const reversal = await withTx(async (session) => {
      const rev = await voidPayment({ payment, user: req.user, reason: String(req.body.reason).trim() });
      return rev;
    });
    await logAudit({
      user: req.user, branchId: payment.branchId, action: 'payment.void', entity: 'payment', entityId: payment._id,
      before: { voided: false }, after: { voided: true, reason: req.body.reason },
      detail: `Reversal record ${reversal._id} created; receipt ${payment.receiptNo || ''} (BR-09)`, ip: req.ip,
    });
    await notifyOwners({ User, type: 'payment_voided', title: 'Payment voided', body: `${payment.receiptNo || 'Payment'} of ${toNum(payment.amount)} ETB voided by ${req.user.name}: ${req.body.reason}`, link: '/payments' });
    res.json({ ok: true, payment, reversal });
  } catch (err) {
    next(err);
  }
});

/** GET /api/payments/summary/daily?userId&date&branchId — till summary (FR-PAY-06). */
router.get('/summary/daily', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    assert(branchId, 400, 'Choose a branch');
    const userId = req.user.role === 'owner' && req.query.userId ? req.query.userId : req.user._id;
    const day = req.query.date ? new Date(`${req.query.date}T00:00:00.000Z`) : today();
    const dayEnd = new Date(day.getTime() + 86400000 - 1);
    const summary = await dailySummary({ userId, branchId, dayStart: day, dayEnd });
    const user = await User.findById(userId).select('name');
    res.json({ date: day.toISOString().slice(0, 10), user: user?.name || '', ...summary });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
