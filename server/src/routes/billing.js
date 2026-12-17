const router = require('express').Router();
const { Plan, Subscription, Freeze, Payment, Member, Branch, Counter, User } = require('../models');
const { requireAuth, requireRole, resolveBranch } = require('../middleware/auth');
const { ApiError, assert, isNonEmpty } = require('../utils/validate');
const { today, parseDate, endAfterMonths, addDays, isoDay } = require('../utils/dates');
const { toDecimal, toNum } = require('../utils/money');
const { withTx } = require('../utils/dbTx');
const { logAudit } = require('../services/audit');
const { notifyOwners } = require('../services/notify');
const { refreshMember, assertNoOverlap, effectiveRenewalStart, computeDiscount, frozenDays } = require('../services/subscription');
const { nextReceiptNo, validatePaymentInput } = require('../services/payment');

/* ---------------- Plans (SRS 3.4) ---------------- */

// GET /api/plans?branchId=&all=1 — selling uses active plans of the branch only (FR-PLN-05).
router.get('/plans', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    const filter = {};
    if (!all) filter.branchId = branchId;
    else if (req.query.branchId) filter.branchId = req.query.branchId;
    if (req.query.all !== '1') filter.active = true;
    const plans = await Plan.find(filter).sort({ durationMonths: 1 }).populate('branchId', 'name code');
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

// POST /api/plans (Owner) — per-branch plan with EN name (+ AM kept for i18n) (FR-PLN-01).
router.post('/plans', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const branchId = req.body.branchId;
    assert(branchId, 400, 'branchId is required');
    assert(isNonEmpty(req.body.name), 400, 'Plan name is required');
    const durationMonths = parseInt(req.body.durationMonths, 10);
    assert(durationMonths >= 1 && durationMonths <= 60, 400, 'Duration must be 1-60 months');
    const plan = await Plan.create({
      branchId,
      name: String(req.body.name).trim(),
      nameAm: String(req.body.nameAm || '').trim(),
      durationMonths,
      price: toDecimal(req.body.price, { allowZero: false }),
    });
    await logAudit({ user: req.user, branchId, action: 'plan.create', entity: 'plan', entityId: plan._id, after: { name: plan.name, price: toNum(plan.price) } });
    res.status(201).json({ plan });
  } catch (err) {
    next(err);
  }
});

// PUT /api/plans/:id (Owner) — edit or deactivate; sold plans are never deleted (FR-PLN-04).
router.put('/plans/:id', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const plan = await Plan.findById(req.params.id);
    assert(plan, 404, 'Plan not found');
    const before = { name: plan.name, durationMonths: plan.durationMonths, price: toNum(plan.price), active: plan.active };
    if (req.body.name !== undefined) plan.name = String(req.body.name).trim();
    if (req.body.nameAm !== undefined) plan.nameAm = String(req.body.nameAm).trim();
    if (req.body.durationMonths !== undefined) {
      const d = parseInt(req.body.durationMonths, 10);
      assert(d >= 1 && d <= 60, 400, 'Duration must be 1-60 months');
      plan.durationMonths = d;
    }
    if (req.body.price !== undefined) plan.price = toDecimal(req.body.price, { allowZero: false });
    if (req.body.active !== undefined) {
      if (!req.body.active && plan.soldCount > 0) {
        // Deactivate is allowed; delete is not (FR-PLN-04).
      }
      plan.active = !!req.body.active;
    }
    await plan.save();
    // BR-04/FR-PLN-03: price changes never affect subscriptions already sold.
    await logAudit({ user: req.user, branchId: plan.branchId, action: 'plan.update', entity: 'plan', entityId: plan._id, before, after: { name: plan.name, durationMonths: plan.durationMonths, price: toNum(plan.price), active: plan.active } });
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

/* ---------------- Sell / renew subscription (SRS 3.5, 10.1) ---------------- */

// GET /api/subscriptions/preview — end date, list price, discount, final price before saving (FR-SUB-01).
router.get('/subscriptions/preview', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const plan = await Plan.findById(req.query.planId);
    assert(plan, 404, 'Plan not found');
    const member = await Member.findById(req.query.memberId);
    assert(member, 404, 'Member not found');
    const chosen = parseDate(req.query.startDate) || today();
    const latest = await Subscription.findOne({ memberId: member._id, status: { $ne: 'cancelled' } }).sort({ endDate: -1 });
    const start = effectiveRenewalStart(chosen, latest);
    const end = endAfterMonths(start, plan.durationMonths);
    const disc = computeDiscount({ listPrice: plan.price, discountType: req.query.discountType, discountValue: req.query.discountValue });
    res.json({
      planName: plan.name, durationMonths: plan.durationMonths,
      chosenStart: isoDay(chosen), start: isoDay(start), end: isoDay(end),
      adjustedForRenewal: latest && start.getTime() !== chosen.getTime(),
      listPrice: toNum(plan.price), discountAmount: toNum(disc.discountAmount), discountPercent: disc.percent,
      finalPrice: toNum(disc.finalPrice),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/subscriptions — sell or renew: subscription + payment saved
 * together atomically (NFR-10, FR-SUB-01, workflow 10.1).
 */
router.post('/subscriptions', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    assert(!all, 400, 'Choose a branch first');
    const member = await Member.findById(req.body.memberId);
    assert(member, 404, 'Member not found');
    assert(String(member.branchId) === String(branchId), 403, 'Member belongs to another branch (AC-01)');
    const plan = await Plan.findById(req.body.planId);
    assert(plan, 404, 'Plan not found');
    assert(String(plan.branchId) === String(branchId), 400, 'Plan belongs to another branch');
    assert(plan.active, 400, 'Plan is not active (FR-PLN-05)');
    const branch = await Branch.findById(branchId);
    const settings = branch.settings || {};

    const chosen = parseDate(req.body.startDate) || today();
    assert(chosen >= addDays(today(), -30), 400, 'Start date too far in the past');

    // Refresh statuses of this member's subs so renewal placement is correct (FR-SUB-06).
    const existing = await Subscription.find({ memberId: member._id, status: { $ne: 'cancelled' } }).sort({ endDate: -1 });
    const latest = existing[0] || null;
    const start = effectiveRenewalStart(chosen, latest);
    const end = endAfterMonths(start, plan.durationMonths); // BR-01
    await assertNoOverlap(member._id, start, end); // BR-03 / FR-SUB-07

    // Discount rules (FR-DSC-01/02, BR-07, AC-08)
    const disc = computeDiscount({ listPrice: plan.price, discountType: req.body.discountType, discountValue: req.body.discountValue });
    const discountAmount = toNum(disc.discountAmount);
    if (discountAmount > 0) {
      assert(isNonEmpty(req.body.discountReason), 400, 'A discount requires a reason (FR-DSC-01)');
      if (req.user.role === 'receptionist' && disc.percent > (settings.receptionistMaxDiscountPct ?? 10)) {
        throw new ApiError(403, `Discount ${disc.percent}% exceeds the receptionist limit of ${settings.receptionistMaxDiscountPct}%. Ask the Owner (AC-08).`);
      }
    }

    const finalPriceNum = toNum(disc.finalPrice);
    let paymentDoc = null;

    const created = await withTx(async (session) => {
      const sub = new Subscription({
        branchId,
        memberId: member._id,
        planId: plan._id,
        planName: plan.name, // copied at sale (BR-04)
        durationMonths: plan.durationMonths,
        startDate: start,
        endDate: end,
        listPrice: plan.price,
        discountAmount: disc.discountAmount,
        discountPercent: disc.percent,
        discountReason: discountAmount > 0 ? String(req.body.discountReason).trim() : '',
        finalPrice: disc.finalPrice,
        soldBy: req.user._id,
      });
      // Status before save: scheduled when start is in the future (early renewal, FR-SUB-03).
      if (start > today()) sub.status = 'scheduled';
      await sub.save({ session });

      if (finalPriceNum > 0) {
        const input = validatePaymentInput({
          amount: req.body.payment?.amount ?? finalPriceNum,
          method: req.body.payment?.method,
          transferReference: req.body.payment?.transferReference,
          category: req.body.payment?.category || 'subscription',
          categoryNote: req.body.payment?.categoryNote,
        });
        const paid = toNum(input.amount);
        if (Math.abs(paid - finalPriceNum) > 0.001) {
          throw new ApiError(400, `Payment amount (${paid.toFixed(2)}) must equal the final price (${finalPriceNum.toFixed(2)}). Full payment at sale (no instalments).`);
        }
        const receiptNo = await nextReceiptNo(branch, session); // FR-PAY-03, BR-10
        paymentDoc = new Payment({
          branchId,
          receiptNo,
          memberId: member._id,
          subscriptionId: sub._id,
          amount: input.amount,
          method: input.method,
          transferReference: input.transferReference,
          transferChannel: String(req.body.payment?.transferChannel || '').trim(),
          category: 'subscription',
          verificationStatus: input.method === 'transfer' ? 'pending' : 'not_required', // P2-TV-01 prep
          receivedBy: req.user._id,
          receivedByName: req.user.name,
          paidAt: new Date(),
        });
        await paymentDoc.save({ session });
        sub.paymentId = paymentDoc._id;
        await sub.save({ session });
      }

      plan.soldCount += 1;
      await plan.save({ session });
      return sub;
    });

    await refreshMember(member._id);
    await logAudit({
      user: req.user, branchId, action: 'subscription.create', entity: 'subscription', entityId: created._id,
      after: { plan: plan.name, start: isoDay(start), end: isoDay(end), list: toNum(plan.price), discount: discountAmount, final: finalPriceNum, reason: req.body.discountReason || '' },
      detail: paymentDoc ? `Receipt ${paymentDoc.receiptNo} (${req.body.payment?.method})` : 'Zero-price sale',
      ip: req.ip,
    });
    await logAudit({
      user: req.user, branchId, action: 'payment.create', entity: 'payment', entityId: paymentDoc?._id,
      after: { receiptNo: paymentDoc?.receiptNo, amount: finalPriceNum, method: req.body.payment?.method },
      ip: req.ip,
    });
    // FR-NOT-04: owner informed when a discount above the receptionist limit is used.
    if (discountAmount > 0 && disc.percent > (settings.receptionistMaxDiscountPct ?? 10) && req.user.role === 'owner') {
      await notifyOwners({ User, type: 'high_discount', title: 'Large discount applied', body: `${member.fullName}: ${disc.percent}% discount on ${plan.name} by ${req.user.name}.`, link: `/members/${member._id}` });
    }

    res.status(201).json({ subscription: created, payment: paymentDoc });
  } catch (err) {
    next(err);
  }
});

// POST /api/subscriptions/:id/cancel — with a reason; payment handling noted (FR-SUB-09, FR-PAY-07).
router.post('/subscriptions/:id/cancel', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const sub = await Subscription.findById(req.params.id);
    assert(sub, 404, 'Subscription not found');
    if (branchId && String(sub.branchId) !== String(branchId)) throw new ApiError(404, 'Subscription not found');
    assert(sub.status !== 'cancelled', 409, 'Subscription is already cancelled');
    assert(isNonEmpty(req.body.reason), 400, 'A cancellation reason is required (FR-SUB-09)');
    const handling = String(req.body.paymentHandling || '').trim(); // e.g. 'refunded in cash', 'kept as credit'
    sub.status = 'cancelled';
    sub.cancelledReason = String(req.body.reason).trim();
    sub.cancelledBy = req.user._id;
    await sub.save();
    await refreshMember(sub.memberId);
    await logAudit({
      user: req.user, branchId: sub.branchId, action: 'subscription.cancel', entity: 'subscription', entityId: sub._id,
      before: { status: 'active' }, after: { status: 'cancelled', reason: sub.cancelledReason },
      detail: handling ? `Payment handling noted (FR-PAY-07): ${handling}` : '', ip: req.ip,
    });
    res.json({ subscription: sub });
  } catch (err) {
    next(err);
  }
});

/* ---------------- Freeze (SRS 3.6) ---------------- */

// POST /api/subscriptions/:id/freeze { startDate, plannedEndDate?, reason }
router.post('/subscriptions/:id/freeze', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const sub = await Subscription.findById(req.params.id);
    assert(sub, 404, 'Subscription not found');
    if (branchId && String(sub.branchId) !== String(branchId)) throw new ApiError(404, 'Subscription not found');
    const branch = await Branch.findById(sub.branchId);
    const settings = branch.settings || {};

    const start = parseDate(req.body.startDate) || today();
    const plannedEnd = parseDate(req.body.plannedEndDate) || null;
    assert(isNonEmpty(req.body.reason), 400, 'A freeze reason is required (FR-FRZ-01)');
    assert(start >= sub.startDate, 400, 'Freeze cannot start before the subscription');
    assert(start <= sub.endDate, 400, 'Subscription is already over');
    if (plannedEnd) {
      assert(plannedEnd >= start, 400, 'Freeze end must be after its start');
      assert(plannedEnd <= sub.endDate, 400, 'Freeze end cannot be after the subscription end');
    }

    // Limits (FR-FRZ-05); outside limits requires the Owner (FR-FRZ-06).
    const openFreeze = await Freeze.findOne({ subscriptionId: sub._id, actualEndDate: null });
    assert(!openFreeze, 409, 'This subscription already has an open freeze');
    const plannedDays = plannedEnd ? Math.round((plannedEnd - start) / 86400000) + 1 : 0;
    const used = sub.freezeDaysUsed || 0;
    if (req.user.role !== 'owner') {
      if (plannedDays && plannedDays < (settings.freezeMinDays ?? 7)) {
        throw new ApiError(403, `Minimum freeze is ${settings.freezeMinDays} days. Ask the Owner (FR-FRZ-05).`);
      }
      if (plannedDays && used + plannedDays > (settings.freezeMaxDays ?? 30)) {
        throw new ApiError(403, `Maximum total freeze is ${settings.freezeMaxDays} days (used ${used}). Ask the Owner (FR-FRZ-05).`);
      }
    }

    const freeze = await Freeze.create({
      branchId: sub.branchId,
      subscriptionId: sub._id,
      memberId: sub.memberId,
      startDate: start,
      plannedEndDate: plannedEnd,
      reason: String(req.body.reason).trim(),
      createdBy: req.user._id,
    });
    sub.status = 'frozen';
    await sub.save();
    await refreshMember(sub.memberId);
    await logAudit({
      user: req.user, branchId: sub.branchId, action: 'subscription.freeze', entity: 'freeze', entityId: freeze._id,
      after: { start: isoDay(start), plannedEnd: plannedEnd ? isoDay(plannedEnd) : 'open', reason: freeze.reason }, ip: req.ip,
    });
    res.status(201).json({ freeze, subscription: sub });
  } catch (err) {
    next(err);
  }
});

// POST /api/freezes/:id/end { actualEndDate? } — end early; only actual days are added (FR-FRZ-04).
router.post('/freezes/:id/end', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const freeze = await Freeze.findById(req.params.id);
    assert(freeze, 404, 'Freeze not found');
    if (branchId && String(freeze.branchId) !== String(branchId)) throw new ApiError(404, 'Freeze not found');
    assert(!freeze.actualEndDate, 409, 'Freeze already ended');

    const sub = await Subscription.findById(freeze.subscriptionId);
    const actualEnd = parseDate(req.body.actualEndDate) || today();
    const days = frozenDays(freeze, actualEnd);

    freeze.actualEndDate = actualEnd;
    freeze.daysApplied = days;
    freeze.endedEarly = !!(freeze.plannedEndDate && actualEnd <= freeze.plannedEndDate);
    freeze.endedBy = req.user._id;
    await freeze.save();

    // BR-06: end date moves forward by the days actually frozen.
    sub.endDate = addDays(sub.endDate, days);
    sub.freezeDaysUsed = (sub.freezeDaysUsed || 0) + days;
    if (sub.status === 'frozen') sub.status = 'active';
    await sub.save();
    await refreshMember(sub.memberId);
    await logAudit({
      user: req.user, branchId: sub.branchId, action: 'subscription.freeze_end', entity: 'freeze', entityId: freeze._id,
      detail: `Frozen ${days} day(s); end date extended to ${isoDay(sub.endDate)} (BR-06)`, ip: req.ip,
    });
    res.json({ freeze, subscription: sub });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
