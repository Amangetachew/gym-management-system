/**
 * /api/me/sessions — member session management
 * GET  /           own sessions list (from, to, status)
 * POST /:id/confirm    scheduled → confirmed
 * POST /:id/cancel     cancel with reason (applies late-cancel rule MP-04)
 */
const router = require('express').Router();
const { requireAuth, requireMember } = require('../../middleware/auth');
const { Session } = require('../../models');
const { assert } = require('../../utils/validate');
const { notifyUser } = require('../../services/notify');
const { User } = require('../../models');

router.use(requireAuth, requireMember);

// ── GET / ─────────────────────────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const filter = { memberId: req.member._id };
    if (req.query.from) filter.startAt = { $gte: new Date(req.query.from) };
    if (req.query.to)   filter.startAt = { ...filter.startAt, $lte: new Date(req.query.to + 'T23:59:59Z') };
    if (req.query.status) filter.status = req.query.status;

    const sessions = await Session.find(filter)
      .sort({ startAt: -1 }).limit(100)
      .populate('trainerId', 'name')
      .lean();

    res.json({ sessions });
  } catch (err) { next(err); }
});

// ── POST /:id/confirm ─────────────────────────────────────────────────────────
router.post('/:id/confirm', async (req, res, next) => {
  try {
    const session = await Session.findOne({ _id: req.params.id, memberId: req.member._id });
    assert(session, 404, 'Session not found');
    assert(session.status === 'scheduled', 400, 'Only scheduled sessions can be confirmed');
    session.status = 'confirmed';
    await session.save();
    res.json({ session });
  } catch (err) { next(err); }
});

// ── POST /:id/cancel ──────────────────────────────────────────────────────────
router.post('/:id/cancel', async (req, res, next) => {
  try {
    assert((req.body.reason || '').trim(), 400, 'Cancellation reason is required');

    const session = await Session.findOne({ _id: req.params.id, memberId: req.member._id });
    assert(session, 404, 'Session not found');
    assert(!['completed', 'cancelled'].includes(session.status), 400, 'Session already ended');

    // Late-cancel rule (MP-04)
    const settings = req.member.branchId?.settings || {};
    const lateCancelHours = settings.lateCancelHours ?? 12;
    const hoursUntilStart = (new Date(session.startAt) - Date.now()) / 3600000;
    const isLateCancel = hoursUntilStart < lateCancelHours && hoursUntilStart > 0;

    session.status = 'cancelled';
    session.cancelReason = `Member cancelled: ${req.body.reason.trim()}${isLateCancel ? ' [late cancellation]' : ''}`;
    await session.save();

    // Notify trainer
    const trainerUser = await User.findById(session.trainerId);
    if (trainerUser) {
      await notifyUser({
        userId: trainerUser._id,
        type: 'session_cancelled',
        title: `Session cancelled${isLateCancel ? ' (late)' : ''}`,
        body: `${req.member.fullName} cancelled the session on ${new Date(session.startAt).toLocaleDateString()}. Reason: ${req.body.reason}`,
        link: '/trainer/schedule',
      });
    }

    res.json({ session, isLateCancel, creditBurned: isLateCancel });
  } catch (err) { next(err); }
});

module.exports = router;
