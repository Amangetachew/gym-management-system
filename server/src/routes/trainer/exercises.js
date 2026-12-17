/**
 * Exercise library routes
 * GET  /api/trainer/exercises          list (search + filter)
 * POST /api/trainer/exercises          create custom exercise
 * PUT  /api/trainer/exercises/:id      edit (own only, unless owner)
 * DELETE /api/trainer/exercises/:id   soft-delete (own only, unless owner)
 * POST /api/trainer/exercises/:id/global  owner: promote to global
 */
const router = require('express').Router();
const { requireAuth, requireRole } = require('../../middleware/auth');
const { Exercise } = require('../../models');
const { assert } = require('../../utils/validate');

// ── List ───────────────────────────────────────────────────────────────────
router.get('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const filter = { active: true };

    // Show global + own exercises
    if (req.user.role === 'trainer') {
      filter.$or = [{ isGlobal: true }, { createdBy: req.user._id }];
    }
    if (req.query.category)   filter.category   = req.query.category;
    if (req.query.equipment)  filter.equipment  = req.query.equipment;
    if (req.query.difficulty) filter.difficulty = req.query.difficulty;
    if (req.query.muscle)     filter.primaryMuscle = new RegExp(req.query.muscle, 'i');
    if (req.query.q) {
      const rx = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.name = rx;
    }

    const exercises = await Exercise.find(filter)
      .sort({ isGlobal: -1, name: 1 })
      .limit(300)
      .lean();

    res.json({ exercises, count: exercises.length });
  } catch (err) { next(err); }
});

// ── Create ─────────────────────────────────────────────────────────────────
router.post('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    assert((req.body.name || '').trim(), 400, 'Exercise name is required');
    assert(req.body.category, 400, 'Category is required');
    const exercise = await Exercise.create({
      ...req.body,
      name: req.body.name.trim(),
      isGlobal: req.user.role === 'owner' ? !!req.body.isGlobal : false,
      createdBy: req.user._id,
    });
    res.status(201).json({ exercise });
  } catch (err) { next(err); }
});

// ── Update ─────────────────────────────────────────────────────────────────
router.put('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const ex = await Exercise.findById(req.params.id);
    assert(ex, 404, 'Exercise not found');
    if (req.user.role === 'trainer') {
      assert(String(ex.createdBy) === String(req.user._id), 403, 'You can only edit your own exercises');
    }
    Object.assign(ex, req.body);
    await ex.save();
    res.json({ exercise: ex });
  } catch (err) { next(err); }
});

// ── Soft delete ────────────────────────────────────────────────────────────
router.delete('/:id', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const ex = await Exercise.findById(req.params.id);
    assert(ex, 404, 'Exercise not found');
    if (req.user.role === 'trainer') {
      assert(String(ex.createdBy) === String(req.user._id), 403, 'You can only delete your own exercises');
    }
    ex.active = false;
    await ex.save();
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Promote to global (owner only) ────────────────────────────────────────
router.post('/:id/global', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const ex = await Exercise.findByIdAndUpdate(req.params.id, { $set: { isGlobal: true } }, { new: true });
    assert(ex, 404, 'Exercise not found');
    res.json({ exercise: ex });
  } catch (err) { next(err); }
});

module.exports = router;
