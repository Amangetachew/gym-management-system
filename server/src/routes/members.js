const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { Member, Branch, Subscription, Freeze, Payment, Attendance, Counter, User } = require('../models');
const { requireAuth, requireRole, resolveBranch } = require('../middleware/auth');
const { ApiError, isValidPhone, normalizePhone, isNonEmpty, assert } = require('../utils/validate');
const { today, parseDate, isoDay } = require('../utils/dates');
const { logAudit } = require('../services/audit');
const { refreshMember } = require('../services/subscription');
const config = require('../config');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, '..', '..', config.uploadDir);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
      cb(null, `m${Date.now()}${Math.round(Math.random() * 1e6)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB (FR-PAY-02 for screenshots, photos smaller)
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpe?g|png|webp)$/i.test(file.mimetype)) cb(null, true);
    else cb(new ApiError(400, 'Only JPG, PNG or WEBP images are allowed'));
  },
});

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** GET /api/members?q&status&sort&order&branchId&format=csv (FR-MEM-07/09/10). */
router.get('/', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    const filter = {};
    if (!all) filter.branchId = branchId;
    else if (req.query.branchId) filter.branchId = req.query.branchId;

    const q = (req.query.q || '').trim();
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i'); // partial matching (FR-MEM-07)
      filter.$or = [{ fullName: rx }, { phone: rx }, { idNumber: rx }, { memberCode: rx }];
    }
    const status = req.query.status;
    if (status && status !== 'all') filter.currentStatus = status;
    if (req.query.active === '1') filter.active = true;

    const sortField = ['fullName', 'joinDate', 'membershipEndDate', 'memberCode'].includes(req.query.sort)
      ? req.query.sort : 'joinDate';
    const order = req.query.order === 'desc' ? -1 : 1;
    const sort = { [sortField]: order };

    const members = await Member.find(filter).sort(sort).limit(5000).populate('branchId', 'name code').lean();

    if (req.query.format === 'csv') {
      const head = 'Member code,Name,Phone,ID number,Status,Membership end,Join date,Branch,Active\n';
      const body = members
        .map((m) => [
          m.memberCode, `"${String(m.fullName).replace(/"/g, '""')}"`, m.phone, m.idNumber,
          m.currentStatus, m.membershipEndDate ? isoDay(m.membershipEndDate) : '',
          isoDay(m.joinDate), `"${m.branchId?.name || ''}"`, m.active ? 'yes' : 'no',
        ].join(','))
        .join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="members-${isoDay(today())}.csv"`);
      return res.send(head + body);
    }
    res.json({ members, count: members.length });
  } catch (err) {
    next(err);
  }
});

/** POST /api/members — register (FR-MEM-01..03). */
router.post('/', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId, all } = resolveBranch(req);
    assert(!all, 400, 'Choose a branch to register the member');
    const b = await Branch.findById(branchId);
    assert(b, 404, 'Branch not found');

    const fullName = String(req.body.fullName || '').trim();
    const idNumber = String(req.body.idNumber || '').trim();
    const phone = normalizePhone(req.body.phone);
    assert(isNonEmpty(fullName), 400, 'Full name is required');
    assert(isNonEmpty(idNumber), 400, 'ID number is required (FR-MEM-01)');
    assert(isValidPhone(phone), 400, 'Phone must be a valid Ethiopian number, e.g. 09XXXXXXXX');

    const dup = await Member.findOne({ branchId, phone });
    if (dup) {
      // FR-MEM-03: show the existing member, never create a duplicate.
      throw new ApiError(409, `Phone already registered: ${dup.fullName} (${dup.memberCode})`);
    }

    const seq = await Counter.next(`member:${branchId}`);
    const memberCode = `${b.code}-${String(seq).padStart(6, '0')}`; // FR-MEM-02

    const member = await Member.create({
      branchId,
      memberCode,
      fullName,
      phone,
      idNumber,
      dateOfBirth: parseDate(req.body.dateOfBirth) || undefined,
      gender: req.body.gender || '',
      emergencyName: String(req.body.emergencyName || '').trim(),
      emergencyPhone: req.body.emergencyPhone ? normalizePhone(req.body.emergencyPhone) : '',
      notes: String(req.body.notes || '').trim(),
      joinDate: today(),
      photoUrl: req.body.photoUrl || '',
    });

    await logAudit({
      user: req.user, branchId, action: 'member.create', entity: 'member',
      entityId: member._id, after: { fullName, phone, idNumber, memberCode }, ip: req.ip,
    });
    res.status(201).json({ member });
  } catch (err) {
    next(err);
  }
});

/** GET /api/members/:id — full profile (FR-MEM-08). */
router.get('/:id', requireAuth, requireRole('owner', 'receptionist', 'trainer'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const member = await Member.findById(req.params.id).populate('branchId', 'name code settings');
    assert(member, 404, 'Member not found');
    if (branchId && String(member.branchId._id) !== String(branchId)) throw new ApiError(404, 'Member not found'); // AC-01

    const [subs, freezes, payments, attendance] = await Promise.all([
      Subscription.find({ memberId: member._id }).sort({ startDate: -1 }).populate('planId', 'name').lean(),
      Freeze.find({ memberId: member._id }).sort({ startDate: -1 }).lean(),
      Payment.find({ memberId: member._id, type: 'payment' }).sort({ paidAt: -1 }).populate('subscriptionId', 'planName startDate endDate').lean(),
      Attendance.find({ memberId: member._id }).sort({ scannedAt: -1 }).limit(200).lean(),
    ]);
    res.json({ member, subs, freezes, payments, attendance });
  } catch (err) {
    next(err);
  }
});

/** PUT /api/members/:id — edit with audit (FR-MEM-05). */
router.put('/:id', requireAuth, requireRole('owner', 'receptionist'), upload.single('photo'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const member = await Member.findById(req.params.id);
    assert(member, 404, 'Member not found');
    if (branchId && String(member.branchId) !== String(branchId)) throw new ApiError(404, 'Member not found');

    const before = { fullName: member.fullName, phone: member.phone, idNumber: member.idNumber, notes: member.notes, emergencyName: member.emergencyName, emergencyPhone: member.emergencyPhone };

    if (req.body.fullName !== undefined) member.fullName = String(req.body.fullName).trim();
    if (req.body.idNumber !== undefined) member.idNumber = String(req.body.idNumber).trim();
    if (req.body.phone !== undefined) {
      const phone = normalizePhone(req.body.phone);
      assert(isValidPhone(phone), 400, 'Phone must be a valid Ethiopian number');
      const dup = await Member.findOne({ branchId: member.branchId, phone, _id: { $ne: member._id } });
      assert(!dup, 409, 'Phone already registered at this branch (FR-MEM-03)');
      member.phone = phone;
    }
    if (req.body.dateOfBirth !== undefined) member.dateOfBirth = parseDate(req.body.dateOfBirth) || undefined;
    if (req.body.gender !== undefined) member.gender = req.body.gender || '';
    if (req.body.emergencyName !== undefined) member.emergencyName = String(req.body.emergencyName).trim();
    if (req.body.emergencyPhone !== undefined) member.emergencyPhone = normalizePhone(req.body.emergencyPhone);
    if (req.body.notes !== undefined) member.notes = String(req.body.notes).trim();
    if (req.file) member.photoUrl = `/files/${req.file.filename}`;

    await member.save();
    await logAudit({
      user: req.user, branchId: member.branchId, action: 'member.update', entity: 'member',
      entityId: member._id, before, after: { fullName: member.fullName, phone: member.phone, idNumber: member.idNumber, photo: !!member.photoUrl }, ip: req.ip,
    });
    res.json({ member });
  } catch (err) {
    next(err);
  }
});

/** POST /api/members/:id/deactivate|activate — never deleted (FR-MEM-06). */
router.post('/:id/:action(deactivate|activate)', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const member = await Member.findById(req.params.id);
    assert(member, 404, 'Member not found');
    if (branchId && String(member.branchId) !== String(branchId)) throw new ApiError(404, 'Member not found');
    member.active = req.params.action === 'activate';
    await member.save();
    await logAudit({
      user: req.user, branchId: member.branchId, action: `member.${req.params.action}`, entity: 'member',
      entityId: member._id, detail: 'Members are never deleted once they have history (FR-MEM-06)', ip: req.ip,
    });
    res.json({ member });
  } catch (err) {
    next(err);
  }
});

/** POST /api/members/:id/card/reprint — logged reprint for a lost card (FR-MEM-12). */
router.post('/:id/card/reprint', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { branchId } = resolveBranch(req);
    const member = await Member.findById(req.params.id);
    assert(member, 404, 'Member not found');
    if (branchId && String(member.branchId) !== String(branchId)) throw new ApiError(404, 'Member not found');
    member.cardReprints += 1;
    await member.save();
    await logAudit({
      user: req.user, branchId: member.branchId, action: 'member.card_reprint', entity: 'member',
      entityId: member._id, detail: `Reprint #${member.cardReprints} with the same code (FR-MEM-12)`, ip: req.ip,
    });
    res.json({ ok: true, cardReprints: member.cardReprints });
  } catch (err) {
    next(err);
  }
});

/** POST /api/members/:id/photo — standalone photo upload (FR-MEM-04). */
router.post('/:id/photo', requireAuth, requireRole('owner', 'receptionist'), upload.single('photo'), async (req, res, next) => {
  try {
    const member = await Member.findById(req.params.id);
    assert(member, 404, 'Member not found');
    assert(req.file, 400, 'Photo file missing');
    member.photoUrl = `/files/${req.file.filename}`;
    await member.save();
    await logAudit({ user: req.user, branchId: member.branchId, action: 'member.photo', entity: 'member', entityId: member._id });
    res.json({ member });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
