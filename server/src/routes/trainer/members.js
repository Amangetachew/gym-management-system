/**
 * Trainer → Members routes
 * GET  /api/trainer/members                      assigned member list
 * POST /api/trainer/members/assign               assign member to trainer
 * DELETE /api/trainer/members/:memberId/unassign
 * GET  /api/trainer/members/:memberId            full profile tabs
 *
 * Goals
 * GET  /api/trainer/members/:memberId/goals
 * POST /api/trainer/members/:memberId/goals
 * PUT  /api/trainer/members/:memberId/goals/:id
 *
 * Health info
 * GET  /api/trainer/members/:memberId/health
 * PUT  /api/trainer/members/:memberId/health
 *
 * Notes
 * GET  /api/trainer/members/:memberId/notes
 * POST /api/trainer/members/:memberId/notes
 * DELETE /api/trainer/members/:memberId/notes/:noteId
 */
const router = require('express').Router();
const { requireAuth, requireRole } = require('../../middleware/auth');
const {
  TrainerAssignment, Member, MemberGoal, MemberHealthInfo, TrainerNote,
  Subscription, Freeze, Payment, Attendance, Session, MemberPlan,
} = require('../../models');
const { assert } = require('../../utils/validate');
const { logAudit } = require('../../services/audit');
const { today, addDays } = require('../../utils/dates');
const { fmtDate } = require('../../utils/dates');

// ── Assigned member list ───────────────────────────────────────────────────
router.get('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user.role === 'owner' && req.query.trainerId
      ? req.query.trainerId : req.user._id;

    const assignments = await TrainerAssignment.find({ trainerId, status: 'active' })
      .populate({
        path: 'memberId',
        populate: { path: 'currentSubscriptionId', select: 'planName endDate' },
      }).lean();

    // Apply optional filters
    let members = assignments.map((a) => a.memberId).filter(Boolean);

    if (req.query.q) {
      const rx = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      members = members.filter((m) => rx.test(m.fullName) || rx.test(m.phone) || rx.test(m.memberCode));
    }
    if (req.query.status && req.query.status !== 'all') {
      members = members.filter((m) => m.currentStatus === req.query.status);
    }

    // Last check-in for each member
    const memberIds = members.map((m) => m._id);
    const lastCheckins = await Attendance.aggregate([
      { $match: { memberId: { $in: memberIds }, result: { $in: ['allowed', 'exception'] } } },
      { $sort: { scannedAt: -1 } },
      { $group: { _id: '$memberId', lastAt: { $first: '$scannedAt' } } },
    ]);
    const checkinMap = Object.fromEntries(lastCheckins.map((c) => [String(c._id), c.lastAt]));

    const result = members.map((m) => ({
      ...m,
      lastCheckin: checkinMap[String(m._id)] || null,
    }));

    res.json({ members: result, count: result.length });
  } catch (err) { next(err); }
});

// ── Assign member ──────────────────────────────────────────────────────────
router.post('/assign', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const { memberId, trainerId: targetTrainer } = req.body;
    const trainerId = req.user.role === 'owner' && targetTrainer ? targetTrainer : req.user._id;
    assert(memberId, 400, 'memberId is required');
    const member = await Member.findById(memberId);
    assert(member, 404, 'Member not found');
    // End any existing active assignment for this member+trainer
    await TrainerAssignment.updateMany(
      { memberId, trainerId, status: 'active' },
      { $set: { status: 'ended', endDate: new Date() } }
    );
    const assignment = await TrainerAssignment.create({
      trainerId, memberId, branchId: member.branchId, startDate: new Date(),
    });
    await logAudit({ user: req.user, action: 'trainer.assign_member', entity: 'trainer_assignment',
      entityId: assignment._id, after: { trainerId, memberId } });
    res.status(201).json({ assignment });
  } catch (err) { next(err); }
});

// ── Unassign member ────────────────────────────────────────────────────────
router.delete('/:memberId/unassign', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user._id;
    await TrainerAssignment.updateMany(
      { memberId: req.params.memberId, trainerId, status: 'active' },
      { $set: { status: 'ended', endDate: new Date() } }
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Full member profile ────────────────────────────────────────────────────
router.get('/:memberId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user._id;
    const { memberId } = req.params;

    // Trainers can only see assigned members
    if (req.user.role === 'trainer') {
      const asgn = await TrainerAssignment.findOne({ trainerId, memberId, status: 'active' });
      assert(asgn, 403, 'This member is not assigned to you');
    }

    const [member, subs, goals, health, notes, sessions, memberPlans, attendance] = await Promise.all([
      Member.findById(memberId).populate('branchId', 'name').lean(),
      Subscription.find({ memberId }).sort({ startDate: -1 }).lean(),
      MemberGoal.find({ memberId }).sort({ createdAt: -1 }).lean(),
      MemberHealthInfo.findOne({ memberId }).lean(),
      TrainerNote.find({ memberId, trainerId }).sort({ createdAt: -1 }).lean(),
      Session.find({ memberId, trainerId }).sort({ startAt: -1 }).limit(20).lean(),
      MemberPlan.find({ memberId }).populate('planId', 'name goal level durationWeeks').sort({ createdAt: -1 }).lean(),
      Attendance.find({ memberId }).sort({ scannedAt: -1 }).limit(60).lean(),
    ]);

    assert(member, 404, 'Member not found');
    // Log health data access
    if (health) {
      await logAudit({ user: req.user, action: 'health_info.view', entity: 'member_health_info',
        entityId: health._id, detail: `Viewed by trainer ${req.user.name}` });
    }

    res.json({ member, subs, goals, health, notes, sessions, memberPlans, attendance });
  } catch (err) { next(err); }
});

// ── Goals ──────────────────────────────────────────────────────────────────
router.get('/:memberId/goals', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const goals = await MemberGoal.find({ memberId: req.params.memberId }).sort({ createdAt: -1 }).lean();
    res.json({ goals });
  } catch (err) { next(err); }
});

router.post('/:memberId/goals', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    assert(req.body.goalType, 400, 'goalType is required');
    const goal = await MemberGoal.create({ ...req.body, memberId: req.params.memberId, trainerId: req.user._id });
    res.status(201).json({ goal });
  } catch (err) { next(err); }
});

router.put('/:memberId/goals/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const goal = await MemberGoal.findOneAndUpdate(
      { _id: req.params.id, memberId: req.params.memberId },
      { $set: req.body }, { new: true }
    );
    assert(goal, 404, 'Goal not found');
    res.json({ goal });
  } catch (err) { next(err); }
});

// ── Health info ────────────────────────────────────────────────────────────
router.get('/:memberId/health', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const health = await MemberHealthInfo.findOne({ memberId: req.params.memberId }).lean();
    if (health) {
      await logAudit({ user: req.user, action: 'health_info.view', entity: 'member_health_info',
        entityId: health._id });
    }
    res.json({ health: health || null });
  } catch (err) { next(err); }
});

router.put('/:memberId/health', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const health = await MemberHealthInfo.findOneAndUpdate(
      { memberId: req.params.memberId },
      { $set: { ...req.body, memberId: req.params.memberId, updatedBy: req.user._id } },
      { new: true, upsert: true }
    );
    await logAudit({ user: req.user, action: 'health_info.update', entity: 'member_health_info',
      entityId: health._id, after: req.body });
    res.json({ health });
  } catch (err) { next(err); }
});

// ── Trainer notes ──────────────────────────────────────────────────────────
router.get('/:memberId/notes', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const filter = { memberId: req.params.memberId };
    if (req.user.role === 'trainer') filter.trainerId = req.user._id;
    const notes = await TrainerNote.find(filter).sort({ createdAt: -1 })
      .populate('trainerId', 'name').lean();
    res.json({ notes });
  } catch (err) { next(err); }
});

router.post('/:memberId/notes', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    assert((req.body.note || '').trim(), 400, 'Note text is required');
    const note = await TrainerNote.create({
      memberId: req.params.memberId,
      trainerId: req.user._id,
      note: req.body.note.trim(),
      tag: req.body.tag || 'general',
    });
    res.status(201).json({ note });
  } catch (err) { next(err); }
});

router.delete('/:memberId/notes/:noteId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const filter = { _id: req.params.noteId, memberId: req.params.memberId };
    if (req.user.role === 'trainer') filter.trainerId = req.user._id;
    const note = await TrainerNote.findOneAndDelete(filter);
    assert(note, 404, 'Note not found');
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Measurements (trainer adds; member adds via /api/me/progress) ──────────
router.get('/:memberId/measurements', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const { Measurement } = require('../../models');
    const measurements = await Measurement.find({ memberId: req.params.memberId })
      .sort({ date: -1 }).limit(60).lean();
    res.json({ measurements });
  } catch (err) { next(err); }
});

router.post('/:memberId/measurements', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const { Measurement } = require('../../models');
    const { assert } = require('../../utils/validate');
    assert(req.body.date, 400, 'date is required');
    const { Member } = require('../../models');
    const member = await Member.findById(req.params.memberId).lean();
    assert(member, 404, 'Member not found');
    const m = await Measurement.create({
      ...req.body,
      memberId: req.params.memberId,
      branchId: member.branchId,
      date: new Date(req.body.date),
      source: 'trainer',
      recordedBy: req.user._id,
    });
    res.status(201).json({ measurement: m });
  } catch (err) { next(err); }
});

module.exports = router;
