/**
 * Workout plan routes
 *
 * Plans
 * GET  /api/trainer/plans              my plans + templates
 * POST /api/trainer/plans              create plan
 * GET  /api/trainer/plans/:id          full plan with days + exercises
 * PUT  /api/trainer/plans/:id          edit header
 * DELETE /api/trainer/plans/:id        soft-delete
 * POST /api/trainer/plans/:id/duplicate
 * POST /api/trainer/plans/:id/template  save as template
 *
 * Plan days
 * POST /api/trainer/plans/:id/days
 * PUT  /api/trainer/plans/:planId/days/:dayId
 * DELETE /api/trainer/plans/:planId/days/:dayId
 *
 * Plan exercises
 * POST   /api/trainer/plans/:planId/days/:dayId/exercises
 * PUT    /api/trainer/plans/:planId/days/:dayId/exercises/:exId
 * DELETE /api/trainer/plans/:planId/days/:dayId/exercises/:exId
 * POST   /api/trainer/plans/:planId/days/:dayId/exercises/reorder
 *
 * Assigned plans
 * GET  /api/trainer/plans/assigned            assigned member plans
 * POST /api/trainer/plans/:id/assign          assign to member
 * PUT  /api/trainer/plans/assigned/:mpId      update status/dates
 */
const router = require('express').Router();
const mongoose = require('mongoose');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { WorkoutPlan, PlanDay, PlanExercise, MemberPlan, Exercise, Member } = require('../../models');
const { assert } = require('../../utils/validate');
const { logAudit } = require('../../services/audit');

// ── helpers ────────────────────────────────────────────────────────────────
async function fullPlan(planId) {
  const plan = await WorkoutPlan.findById(planId).lean();
  if (!plan) return null;
  const days = await PlanDay.find({ planId }).sort({ dayNumber: 1 }).lean();
  const dayIds = days.map((d) => d._id);
  const exercises = await PlanExercise.find({ planDayId: { $in: dayIds } })
    .sort({ orderIndex: 1 })
    .populate('exerciseId', 'name category primaryMuscle equipment difficulty mediaUrl')
    .lean();
  const exByDay = {};
  for (const e of exercises) {
    const k = String(e.planDayId);
    if (!exByDay[k]) exByDay[k] = [];
    exByDay[k].push(e);
  }
  return { ...plan, days: days.map((d) => ({ ...d, exercises: exByDay[String(d._id)] || [] })) };
}

// ── List plans ─────────────────────────────────────────────────────────────
router.get('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const filter = { active: true };
    if (req.user.role === 'trainer') {
      filter.$or = [
        { trainerId: req.user._id },
        { isGlobal: true, isTemplate: true },
      ];
    }
    if (req.query.isTemplate !== undefined) filter.isTemplate = req.query.isTemplate === 'true';
    if (req.query.goal) filter.goal = req.query.goal;

    const plans = await WorkoutPlan.find(filter).sort({ updatedAt: -1 }).lean();
    res.json({ plans });
  } catch (err) { next(err); }
});

// ── Assigned plans list ────────────────────────────────────────────────────
router.get('/assigned', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const filter = { trainerId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.memberId) filter.memberId = req.query.memberId;
    const mps = await MemberPlan.find(filter)
      .populate('memberId', 'fullName photoUrl memberCode')
      .populate('planId', 'name goal level durationWeeks')
      .sort({ createdAt: -1 }).lean();
    res.json({ memberPlans: mps });
  } catch (err) { next(err); }
});

// ── Create plan ────────────────────────────────────────────────────────────
router.post('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    assert((req.body.name || '').trim(), 400, 'Plan name is required');
    const plan = await WorkoutPlan.create({
      ...req.body,
      name: req.body.name.trim(),
      trainerId: req.user._id,
      branchId: req.user.branchId || undefined,
      isGlobal: req.user.role === 'owner' ? !!req.body.isGlobal : false,
    });
    res.status(201).json({ plan });
  } catch (err) { next(err); }
});

// ── Get full plan ──────────────────────────────────────────────────────────
router.get('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const plan = await fullPlan(req.params.id);
    assert(plan, 404, 'Plan not found');
    res.json({ plan });
  } catch (err) { next(err); }
});

// ── Update plan header ─────────────────────────────────────────────────────
router.put('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const plan = await WorkoutPlan.findById(req.params.id);
    assert(plan, 404, 'Plan not found');
    if (req.user.role === 'trainer') assert(String(plan.trainerId) === String(req.user._id), 403, 'Not your plan');
    Object.assign(plan, req.body);
    await plan.save();
    res.json({ plan });
  } catch (err) { next(err); }
});

// ── Soft delete ────────────────────────────────────────────────────────────
router.delete('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const plan = await WorkoutPlan.findById(req.params.id);
    assert(plan, 404, 'Plan not found');
    if (req.user.role === 'trainer') assert(String(plan.trainerId) === String(req.user._id), 403, 'Not your plan');
    plan.active = false;
    await plan.save();
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Duplicate plan ─────────────────────────────────────────────────────────
router.post('/:id/duplicate', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const original = await fullPlan(req.params.id);
    assert(original, 404, 'Plan not found');
    const copy = await WorkoutPlan.create({
      ...original, _id: undefined, name: `${original.name} (copy)`,
      trainerId: req.user._id, isTemplate: false, isGlobal: false, createdAt: undefined, updatedAt: undefined,
    });
    for (const day of original.days) {
      const newDay = await PlanDay.create({ ...day, _id: undefined, planId: copy._id });
      for (const ex of day.exercises) {
        await PlanExercise.create({ ...ex, _id: undefined, planDayId: newDay._id });
      }
    }
    res.status(201).json({ plan: await fullPlan(copy._id) });
  } catch (err) { next(err); }
});

// ── Save as template ───────────────────────────────────────────────────────
router.post('/:id/template', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const plan = await WorkoutPlan.findByIdAndUpdate(req.params.id,
      { $set: { isTemplate: true } }, { new: true });
    assert(plan, 404, 'Plan not found');
    res.json({ plan });
  } catch (err) { next(err); }
});

// ── Add day ────────────────────────────────────────────────────────────────
router.post('/:id/days', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    assert(req.body.dayNumber, 400, 'dayNumber is required');
    const day = await PlanDay.create({ ...req.body, planId: req.params.id });
    res.status(201).json({ day });
  } catch (err) { next(err); }
});

// ── Update day ─────────────────────────────────────────────────────────────
router.put('/:planId/days/:dayId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const day = await PlanDay.findOneAndUpdate(
      { _id: req.params.dayId, planId: req.params.planId },
      { $set: req.body }, { new: true }
    );
    assert(day, 404, 'Day not found');
    res.json({ day });
  } catch (err) { next(err); }
});

// ── Delete day ─────────────────────────────────────────────────────────────
router.delete('/:planId/days/:dayId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    await PlanDay.findOneAndDelete({ _id: req.params.dayId, planId: req.params.planId });
    await PlanExercise.deleteMany({ planDayId: req.params.dayId });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Add exercise to day ────────────────────────────────────────────────────
router.post('/:planId/days/:dayId/exercises', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    assert(req.body.exerciseId, 400, 'exerciseId is required');
    const count = await PlanExercise.countDocuments({ planDayId: req.params.dayId });
    const ex = await PlanExercise.create({
      ...req.body, planDayId: req.params.dayId, orderIndex: req.body.orderIndex ?? count,
    });
    res.status(201).json({ exercise: await ex.populate('exerciseId', 'name category primaryMuscle') });
  } catch (err) { next(err); }
});

// ── Update plan exercise ───────────────────────────────────────────────────
router.put('/:planId/days/:dayId/exercises/:exId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const ex = await PlanExercise.findOneAndUpdate(
      { _id: req.params.exId, planDayId: req.params.dayId },
      { $set: req.body }, { new: true }
    ).populate('exerciseId', 'name category primaryMuscle');
    assert(ex, 404, 'Exercise entry not found');
    res.json({ exercise: ex });
  } catch (err) { next(err); }
});

// ── Remove exercise from day ───────────────────────────────────────────────
router.delete('/:planId/days/:dayId/exercises/:exId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    await PlanExercise.findOneAndDelete({ _id: req.params.exId, planDayId: req.params.dayId });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Reorder exercises in a day ─────────────────────────────────────────────
router.post('/:planId/days/:dayId/exercises/reorder', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const { order } = req.body; // array of exercise IDs in new order
    assert(Array.isArray(order), 400, 'order must be an array of exercise IDs');
    await Promise.all(order.map((id, idx) =>
      PlanExercise.findByIdAndUpdate(id, { $set: { orderIndex: idx } })
    ));
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Assign plan to member (with deep-copy snapshot — A7) ──────────────────
router.post('/:id/assign', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const { memberId, startDate, endDate } = req.body;
    assert(memberId && startDate, 400, 'memberId and startDate are required');

    // Enforce one active plan per member (D6) — set previous to completed
    await MemberPlan.updateMany(
      { memberId, status: 'active' },
      { $set: { status: 'completed' } }
    );

    // Deep-copy the full plan into the snapshot (A7)
    const fullPlan = await fullPlanData(req.params.id);
    assert(fullPlan, 404, 'Plan not found');

    const snapshot = {
      name:          fullPlan.name,
      goal:          fullPlan.goal,
      level:         fullPlan.level,
      durationWeeks: fullPlan.durationWeeks,
      daysPerWeek:   fullPlan.daysPerWeek,
      description:   fullPlan.description,
      days: fullPlan.days.map((day) => ({
        dayNumber: day.dayNumber,
        title:     day.title,
        isRest:    day.isRest,
        notes:     day.notes,
        exercises: (day.exercises || []).map((ex) => ({
          exerciseId:   ex.exerciseId?._id || ex.exerciseId,
          exerciseName: ex.exerciseId?.name || '',
          mediaUrl:     ex.exerciseId?.mediaUrl || '',
          orderIndex:   ex.orderIndex,
          groupId:      ex.groupId,
          sets:         ex.sets,
          reps:         ex.reps,
          restSeconds:  ex.restSeconds,
          weight:       ex.weight,
          tempo:        ex.tempo,
          rpe:          ex.rpe,
          notes:        ex.notes,
        })),
      })),
    };

    const mp = await MemberPlan.create({
      memberId,
      planId: req.params.id,
      trainerId: req.user._id,
      startDate: new Date(startDate),
      endDate: endDate ? new Date(endDate) : undefined,
      snapshot,
    });

    await logAudit({
      user: req.user, action: 'plan.assign', entity: 'member_plan', entityId: mp._id,
      after: { planId: req.params.id, memberId, startDate, snapshotName: snapshot.name },
    });
    res.status(201).json({ memberPlan: mp });
  } catch (err) { next(err); }
});

// ── Update assigned plan status ────────────────────────────────────────────
router.put('/assigned/:mpId', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const mp = await MemberPlan.findByIdAndUpdate(req.params.mpId, { $set: req.body }, { new: true });
    assert(mp, 404, 'Member plan not found');
    res.json({ memberPlan: mp });
  } catch (err) { next(err); }
});

// ── Helper: load full plan with days + exercises ───────────────────────────
async function fullPlanData(planId) {
  const plan = await WorkoutPlan.findById(planId).lean();
  if (!plan) return null;
  const days = await PlanDay.find({ planId }).sort({ dayNumber: 1 }).lean();
  const dayIds = days.map((d) => d._id);
  const exercises = await PlanExercise.find({ planDayId: { $in: dayIds } })
    .sort({ orderIndex: 1 })
    .populate('exerciseId', 'name category primaryMuscle equipment mediaUrl')
    .lean();
  const exByDay = {};
  for (const e of exercises) {
    const k = String(e.planDayId);
    if (!exByDay[k]) exByDay[k] = [];
    exByDay[k].push(e);
  }
  return { ...plan, days: days.map((d) => ({ ...d, exercises: exByDay[String(d._id)] || [] })) };
}

module.exports = router;
