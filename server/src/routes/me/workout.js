/**
 * /api/me/workout — member workout routes (reads snapshot only, MP-03)
 * GET  /active        active member plan (snapshot)
 * GET  /today         today's day + exercises + existing logs
 * POST /logs          log a set/exercise
 * PUT  /logs/:id      edit own log (same day or within backfill window)
 * GET  /history       past plans + completion %
 */
const router = require('express').Router();
const { requireAuth, requireMember } = require('../../middleware/auth');
const { MemberPlan, WorkoutLog } = require('../../models');
const { assert } = require('../../utils/validate');
const { today, addDays } = require('../../utils/dates');

router.use(requireAuth, requireMember);

// ── GET /active ──────────────────────────────────────────────────────────────
router.get('/active', async (req, res, next) => {
  try {
    const plan = await MemberPlan.findOne({ memberId: req.member._id, status: 'active' }).lean();
    if (!plan) return res.json({ plan: null });

    // Compute completion % from logs
    const totalExercises = plan.snapshot?.days
      ?.filter((d) => !d.isRest)
      .reduce((sum, d) => sum + (d.exercises?.length || 0), 0) || 0;

    const loggedCount = await WorkoutLog.countDocuments({
      memberPlanId: plan._id,
      memberId: req.member._id,
    });

    res.json({ plan: { ...plan, completionPct: totalExercises ? Math.min(100, Math.round((loggedCount / totalExercises) * 100)) : 0 } });
  } catch (err) { next(err); }
});

// ── GET /today ───────────────────────────────────────────────────────────────
router.get('/today', async (req, res, next) => {
  try {
    const plan = await MemberPlan.findOne({ memberId: req.member._id, status: 'active' }).lean();
    if (!plan || !plan.snapshot?.days?.length) return res.json({ day: null, logs: [] });

    const start = new Date(plan.startDate);
    const now = today();
    const elapsed = Math.floor((now - start) / 86400000);
    const daysPerWeek = plan.snapshot.daysPerWeek || plan.snapshot.days.length;
    const weekDay = elapsed % daysPerWeek; // 0-indexed
    const dayIdx = weekDay % plan.snapshot.days.length;
    const day = plan.snapshot.days[dayIdx] || plan.snapshot.days[0];

    // Load today's logs for the member on this plan
    const todayStr = now.toISOString().slice(0, 10);
    const logs = await WorkoutLog.find({
      memberPlanId: plan._id,
      memberId: req.member._id,
      date: { $gte: new Date(todayStr), $lt: new Date(new Date(todayStr).getTime() + 86400000) },
    }).lean();

    res.json({ plan: { _id: plan._id, name: plan.snapshot.name }, day, dayIdx, logs });
  } catch (err) { next(err); }
});

// ── POST /logs ───────────────────────────────────────────────────────────────
router.post('/logs', async (req, res, next) => {
  try {
    const { memberPlanId, snapshotExerciseId, date, setsDone, repsDone, weightUsed, notes } = req.body;
    assert(memberPlanId, 400, 'memberPlanId is required');
    assert(snapshotExerciseId, 400, 'snapshotExerciseId is required');
    assert(date, 400, 'date is required');

    const plan = await MemberPlan.findOne({ _id: memberPlanId, memberId: req.member._id }).lean();
    assert(plan, 404, 'Plan not found or not assigned to you');
    assert(plan.status === 'active', 400, 'Can only log workouts for your active plan');

    // MP-03: only allow logging for today or within the backfill window
    const logDate = new Date(date);
    const settings = req.member.branchId?.settings || {};
    const backfillDays = settings.workoutLogBackfillDays ?? 2;
    const earliest = addDays(today(), -backfillDays);
    assert(logDate >= earliest, 400, `Workout logs can only be entered up to ${backfillDays} day(s) in the past`);
    assert(logDate <= new Date(), 400, 'Cannot log workouts in the future');

    const log = await WorkoutLog.create({
      memberPlanId,
      planExerciseId: snapshotExerciseId, // references the snapshot exercise _id
      memberId: req.member._id,
      date: logDate,
      setsDone, repsDone, weightUsed,
      notes: notes || '',
    });
    res.status(201).json({ log });
  } catch (err) { next(err); }
});

// ── PUT /logs/:id ─────────────────────────────────────────────────────────────
router.put('/logs/:id', async (req, res, next) => {
  try {
    const log = await WorkoutLog.findOne({ _id: req.params.id, memberId: req.member._id });
    assert(log, 404, 'Log not found');

    // Only allow editing within the backfill window
    const settings = req.member.branchId?.settings || {};
    const backfillDays = settings.workoutLogBackfillDays ?? 2;
    const earliest = addDays(today(), -backfillDays);
    assert(new Date(log.date) >= earliest, 400, `Cannot edit logs older than ${backfillDays} day(s)`);

    const allowed = ['setsDone', 'repsDone', 'weightUsed', 'notes'];
    for (const k of allowed) if (req.body[k] !== undefined) log[k] = req.body[k];
    await log.save();
    res.json({ log });
  } catch (err) { next(err); }
});

// ── GET /history ─────────────────────────────────────────────────────────────
router.get('/history', async (req, res, next) => {
  try {
    const plans = await MemberPlan.find({ memberId: req.member._id })
      .sort({ createdAt: -1 }).lean();

    const result = await Promise.all(plans.map(async (plan) => {
      const totalEx = plan.snapshot?.days
        ?.filter((d) => !d.isRest)
        .reduce((s, d) => s + (d.exercises?.length || 0), 0) || 0;
      const logged = await WorkoutLog.countDocuments({ memberPlanId: plan._id, memberId: req.member._id });
      return {
        _id: plan._id,
        name: plan.snapshot?.name || '—',
        goal: plan.snapshot?.goal,
        status: plan.status,
        startDate: plan.startDate,
        endDate: plan.endDate,
        completionPct: totalEx ? Math.min(100, Math.round((logged / totalEx) * 100)) : 0,
      };
    }));

    res.json({ plans: result });
  } catch (err) { next(err); }
});

module.exports = router;
