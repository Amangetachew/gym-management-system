const router = require('express').Router();
const { Attendance, Member } = require('../models');
const { requireAuth, requireRole, resolveBranch } = require('../middleware/auth');
const { assert } = require('../utils/validate');
const { today, parseDate, isoDay } = require('../utils/dates');
const { performCheckIn } = require('../services/checkin');
const { logAudit } = require('../services/audit');

/**
 * POST /api/checkin { code, allowException? }
 * Result in under 2 seconds (NFR-01); every scan is logged (FR-CHK-09);
 * owner exception allowed (FR-CHK-11).
 */
router.post('/', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    assert(!all, 400, 'Check-in requires a branch context');
    const code = String(req.body.code || '').trim();
    assert(code, 400, 'Scan or type a member code');
    const { decision, member } = await performCheckIn({
      code,
      staffUser: req.user,
      branchId,
      allowException: !!req.body.allowException,
    });
    res.json({ ...decision, member });
  } catch (err) {
    next(err);
  }
});

/** GET /api/attendance?date&branchId — daily list + counts (FR-CHK-13). */
router.get('/list', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    const filter = {};
    if (!all) filter.branchId = branchId;
    else if (req.query.branchId) filter.branchId = req.query.branchId;
    const date = parseDate(req.query.date) || today();
    filter.businessDate = date;
    const rows = await Attendance.find(filter).sort({ scannedAt: -1 }).limit(1000)
      .populate('memberId', 'fullName memberCode photoUrl')
      .lean();
    const counts = { allowed: 0, refused: 0, duplicate: 0, exception: 0 };
    for (const r of rows) counts[r.result] = (counts[r.result] || 0) + 1;
    res.json({ date: isoDay(date), rows, counts });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
