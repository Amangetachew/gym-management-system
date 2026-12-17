/**
 * Trainer session / schedule routes
 * GET  /api/trainer/sessions          list (date range)
 * POST /api/trainer/sessions          create (single or recurring)
 * PUT  /api/trainer/sessions/:id      edit / reschedule
 * POST /api/trainer/sessions/:id/complete
 * POST /api/trainer/sessions/:id/cancel
 * DELETE /api/trainer/sessions/:id   delete a single session
 *
 * GET  /api/trainer/availability      get working hours
 * PUT  /api/trainer/availability      set working hours
 */
const router = require('express').Router();
const mongoose = require('mongoose');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { Session, TrainerAvailability, Member } = require('../../models');
const { assert } = require('../../utils/validate');
const { logAudit } = require('../../services/audit');

// ── List sessions ──────────────────────────────────────────────────────────
router.get('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user.role === 'owner' && req.query.trainerId
      ? req.query.trainerId
      : req.user._id;

    const filter = { trainerId };
    if (req.query.from) filter.startAt = { $gte: new Date(req.query.from) };
    if (req.query.to)   filter.startAt = { ...filter.startAt, $lte: new Date(req.query.to + 'T23:59:59Z') };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.memberId) filter.memberId = req.query.memberId;

    const sessions = await Session.find(filter)
      .sort({ startAt: 1 })
      .limit(500)
      .populate('memberId', 'fullName photoUrl memberCode phone')
      .lean();

    res.json({ sessions });
  } catch (err) { next(err); }
});

// ── Create session(s) ──────────────────────────────────────────────────────
router.post('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user._id;
    const {
      memberId, type = 'personal', title = '', startAt, endAt,
      location = '', notes = '', recurrence,
    } = req.body;

    assert(startAt && endAt, 400, 'startAt and endAt are required');
    const start = new Date(startAt);
    const end   = new Date(endAt);
    assert(end > start, 400, 'endAt must be after startAt');

    // Conflict check (skip for blocked time and group classes)
    if (type !== 'blocked' && type !== 'group') {
      const clash = await Session.findOne({
        trainerId,
        status: { $nin: ['cancelled'] },
        $or: [{ startAt: { $lt: end }, endAt: { $gt: start } }],
      });
      if (clash) return res.status(409).json({ error: 'You already have a session in that time slot.' });
    }

    const created = [];

    if (recurrence && recurrence.type !== 'none') {
      // Build recurring sessions
      const recurrenceId = new mongoose.Types.ObjectId();
      const rule = `${recurrence.type}:${(recurrence.days || []).join(',')}:${recurrence.times || 1}`;
      const dates = buildRecurringDates(start, end, recurrence);
      for (const { s, e } of dates) {
        created.push(await Session.create({
          trainerId, branchId: req.user.branchId, memberId: memberId || null,
          type, title, startAt: s, endAt: e, location, notes,
          recurrenceId, recurrenceRule: rule,
        }));
      }
    } else {
      const sess = await Session.create({
        trainerId, branchId: req.user.branchId, memberId: memberId || null,
        type, title, startAt: start, endAt: end, location, notes,
      });
      created.push(sess);
    }

    await logAudit({ user: req.user, action: 'session.create', entity: 'session', entityId: created[0]._id,
      after: { type, startAt, memberId, count: created.length } });
    res.status(201).json({ sessions: created });
  } catch (err) { next(err); }
});

// ── Update session ─────────────────────────────────────────────────────────
router.put('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const sess = await Session.findById(req.params.id);
    assert(sess, 404, 'Session not found');
    if (req.user.role === 'trainer') assert(String(sess.trainerId) === String(req.user._id), 403, 'Not your session');

    const { scope = 'one' } = req.body; // 'one' | 'following' | 'all'
    const fields = ['memberId','type','title','startAt','endAt','location','notes','status'];

    if (scope === 'one' || !sess.recurrenceId) {
      for (const f of fields) if (req.body[f] !== undefined) sess[f] = req.body[f];
      await sess.save();
      res.json({ session: sess });
    } else {
      // Update this + following or all in the recurrence group
      const filter = { recurrenceId: sess.recurrenceId };
      if (scope === 'following') filter.startAt = { $gte: sess.startAt };
      const updates = {};
      for (const f of fields) if (req.body[f] !== undefined) updates[f] = req.body[f];
      await Session.updateMany(filter, { $set: updates });
      res.json({ ok: true, scope });
    }
  } catch (err) { next(err); }
});

// ── Complete session ───────────────────────────────────────────────────────
router.post('/:id/complete', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const sess = await Session.findById(req.params.id);
    assert(sess, 404, 'Session not found');
    assert(new Date() >= sess.startAt, 400, 'Cannot mark as completed before the session starts');
    sess.status = 'completed';
    sess.completedAt = new Date();
    sess.completedBy = req.user._id;
    await sess.save();
    await logAudit({ user: req.user, action: 'session.complete', entity: 'session', entityId: sess._id });
    res.json({ session: sess });
  } catch (err) { next(err); }
});

// ── Cancel session ─────────────────────────────────────────────────────────
router.post('/:id/cancel', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const sess = await Session.findById(req.params.id);
    assert(sess, 404, 'Session not found');
    assert((req.body.reason || '').trim(), 400, 'Cancellation reason is required');
    const { scope = 'one' } = req.body;

    if (scope === 'one' || !sess.recurrenceId) {
      sess.status = 'cancelled';
      sess.cancelReason = req.body.reason.trim();
      await sess.save();
    } else {
      const filter = { recurrenceId: sess.recurrenceId, status: { $nin: ['completed', 'cancelled'] } };
      if (scope === 'following') filter.startAt = { $gte: sess.startAt };
      await Session.updateMany(filter, { $set: { status: 'cancelled', cancelReason: req.body.reason.trim() } });
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Delete single session ──────────────────────────────────────────────────
router.delete('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const sess = await Session.findById(req.params.id);
    assert(sess, 404, 'Session not found');
    if (req.user.role === 'trainer') assert(String(sess.trainerId) === String(req.user._id), 403, 'Not your session');
    await sess.deleteOne();
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Availability ───────────────────────────────────────────────────────────
router.get('/availability', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.query.trainerId || req.user._id;
    const slots = await TrainerAvailability.find({ trainerId }).sort({ weekday: 1 }).lean();
    res.json({ availability: slots });
  } catch (err) { next(err); }
});

router.put('/availability', requireAuth, requireRole('trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user._id;
    const { slots } = req.body; // array of { weekday, startTime, endTime, slotMinutes, bufferMinutes }
    assert(Array.isArray(slots), 400, 'slots must be an array');
    await TrainerAvailability.deleteMany({ trainerId });
    const created = slots.length
      ? await TrainerAvailability.insertMany(slots.map((s) => ({ ...s, trainerId })))
      : [];
    res.json({ availability: created });
  } catch (err) { next(err); }
});

// ── Helper: generate recurring dates ──────────────────────────────────────
function buildRecurringDates(start, end, recurrence) {
  const duration = end - start; // ms
  const dates = [];
  const { type, days = [], times = 8 } = recurrence;
  const dayNames = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  let cursor = new Date(start);
  let count = 0;
  const max = Math.min(Number(times) || 8, 52);

  while (count < max) {
    if (type === 'daily') {
      dates.push({ s: new Date(cursor), e: new Date(cursor.getTime() + duration) });
      cursor.setDate(cursor.getDate() + 1);
      count++;
    } else if (type === 'weekly') {
      const curDay = dayNames[cursor.getDay()];
      if (!days.length || days.includes(curDay)) {
        dates.push({ s: new Date(cursor), e: new Date(cursor.getTime() + duration) });
        count++;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    if (cursor - start > 365 * 86400000) break; // hard cap 1 year
  }
  return dates;
}

module.exports = router;
