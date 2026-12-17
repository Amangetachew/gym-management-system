/**
 * /api/me/progress — member progress (measurements + goals)
 * GET  /              latest measurements + goals
 * POST /              self-entry measurement (source: member, MP-08)
 * GET  /goals         own goals
 *
 * Also:
 * GET  /api/trainer/members/:memberId/measurements   trainer reads
 * POST /api/trainer/members/:memberId/measurements   trainer adds
 */
const router = require('express').Router();
const { requireAuth, requireMember } = require('../../middleware/auth');
const { Measurement, MemberGoal } = require('../../models');
const { assert } = require('../../utils/validate');

router.use(requireAuth, requireMember);

// ── GET / ─────────────────────────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const [measurements, goals] = await Promise.all([
      Measurement.find({ memberId: req.member._id })
        .sort({ date: -1 }).limit(60).lean(),
      MemberGoal.find({ memberId: req.member._id }).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ measurements, goals });
  } catch (err) { next(err); }
});

// ── POST / — self-entry measurement (MP-08) ───────────────────────────────────
router.post('/', async (req, res, next) => {
  try {
    const { date, weightKg, bodyFatPct, chestCm, waistCm, hipsCm, armCm, thighCm, notes } = req.body;
    assert(date, 400, 'date is required');
    const m = await Measurement.create({
      memberId: req.member._id,
      branchId: req.member.branchId._id || req.member.branchId,
      date: new Date(date),
      weightKg, bodyFatPct, chestCm, waistCm, hipsCm, armCm, thighCm,
      notes: notes || '',
      source: 'member',       // MP-08: flagged so trainer knows it's self-reported
      recordedBy: req.user._id,
    });
    res.status(201).json({ measurement: m });
  } catch (err) { next(err); }
});

// ── GET /goals ────────────────────────────────────────────────────────────────
router.get('/goals', async (req, res, next) => {
  try {
    const goals = await MemberGoal.find({ memberId: req.member._id })
      .sort({ createdAt: -1 }).lean();
    res.json({ goals });
  } catch (err) { next(err); }
});

module.exports = router;
