const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { Branch, User, AuditLog } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ApiError, assert, isValidPhone, normalizePhone } = require('../utils/validate');
const { logAudit } = require('../services/audit');

/* ---------------- Branches + settings (SRS 3.2, 3.17) ---------------- */

router.get('/branches', requireAuth, async (req, res, next) => {
  try {
    // Staff: only their branch; owner: all (FR-BR-03/04).
    if (req.user.role !== 'owner') {
      const b = req.user.branchId && req.user.branchId._id ? req.user.branchId : await Branch.findById(req.user.branchId);
      return res.json({ branches: b ? [b] : [] });
    }
    const branches = await Branch.find().sort({ code: 1 });
    res.json({ branches });
  } catch (err) {
    next(err);
  }
});

router.post('/branches', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    assert((req.body.name || '').trim(), 400, 'Branch name is required');
    assert((req.body.code || '').trim(), 400, 'Branch short code is required (e.g. G1)');
    const branch = await Branch.create({
      name: String(req.body.name).trim(),
      code: String(req.body.code).trim().toUpperCase(),
      address: String(req.body.address || '').trim(),
      phone: String(req.body.phone || '').trim(),
      settings: { ...(req.body.settings || {}), gymName: String(req.body.settings?.gymName || req.body.name || '').trim() },
    });
    // NFR-15: adding a third branch needs only configuration, not code changes.
    await logAudit({ user: req.user, action: 'branch.create', entity: 'branch', entityId: branch._id, after: { name: branch.name, code: branch.code } });
    res.status(201).json({ branch });
  } catch (err) {
    next(err);
  }
});

router.put('/branches/:id', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const branch = await Branch.findById(req.params.id);
    assert(branch, 404, 'Branch not found');
    const before = { name: branch.name, address: branch.address, settings: branch.settings };
    for (const k of ['name', 'address', 'phone']) {
      if (req.body[k] !== undefined) branch[k] = String(req.body[k]).trim();
    }
    if (req.body.code !== undefined) branch.code = String(req.body.code).trim().toUpperCase();
    if (req.body.settings) {
      const s = req.body.settings;
      for (const k of ['gymName', 'logoUrl', 'address', 'phone', 'openingHours', 'receiptFooter']) {
        if (s[k] !== undefined) branch.settings[k] = String(s[k]).trim();
      }
      for (const k of ['expiringSoonDays', 'freezeMinDays', 'freezeMaxDays', 'receptionistMaxDiscountPct', 'sessionTimeoutMinutes', 'checkinRepeatMinutes']) {
        if (s[k] !== undefined && Number(s[k]) >= 0) branch.settings[k] = parseInt(s[k], 10);
      }
    }
    await branch.save();
    await logAudit({ user: req.user, branchId: branch._id, action: 'branch.update', entity: 'branch', entityId: branch._id, before, after: { name: branch.name, settings: branch.settings } });
    res.json({ branch });
  } catch (err) {
    next(err);
  }
});

/* ---------------- Staff accounts (SRS 3.1 / FR-AUTH-03/06) ---------------- */

router.get('/users', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const filter = { role: { $in: ['receptionist', 'trainer'] } };
    if (req.query.branchId) filter.branchId = req.query.branchId;
    const users = await User.find(filter).populate('branchId', 'name code').sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const role = req.body.role;
    assert(['receptionist', 'trainer'].includes(role), 400, 'Role must be receptionist or trainer (Owner manages staff)');
    assert((req.body.name || '').trim(), 400, 'Name is required');
    assert(req.body.branchId, 400, 'A branch must be assigned (FR-AUTH-03)');
    const password = (req.body.password || '').trim() || crypto.randomBytes(4).toString('hex') + 'A1';
    assert(password.length >= 8, 400, 'Password must be at least 8 characters (FR-AUTH-04)');
    const user = await User.create({
      name: String(req.body.name).trim(),
      phone: req.body.phone ? normalizePhone(req.body.phone) : '',
      email: (req.body.email || '').trim().toLowerCase() || undefined,
      passwordHash: await bcrypt.hash(password, 10),
      role,
      branchId: req.body.branchId,
      mustChangePassword: true, // temporary password flow (FR-AUTH-06)
    });
    await logAudit({ user: req.user, branchId: req.body.branchId, action: 'user.create', entity: 'user', entityId: user._id, after: { name: user.name, role, branchId: req.body.branchId } });
    res.status(201).json({ user, tempPassword: req.body.password ? undefined : password });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    assert(user, 404, 'User not found');
    assert(user.role !== 'owner', 403, 'Owner accounts are managed directly in the database');
    const before = { name: user.name, branchId: user.branchId, active: user.active, phone: user.phone };
    if (req.body.name !== undefined) user.name = String(req.body.name).trim();
    if (req.body.phone !== undefined) {
      const phone = normalizePhone(req.body.phone);
      assert(isValidPhone(phone), 400, 'Phone must be a valid Ethiopian number');
      user.phone = phone;
    }
    if (req.body.branchId !== undefined) user.branchId = req.body.branchId || null;
    if (req.body.active !== undefined) user.active = !!req.body.active;
    await user.save();
    await logAudit({ user: req.user, action: 'user.update', entity: 'user', entityId: user._id, before, after: { name: user.name, branchId: user.branchId, active: user.active } });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

/** POST /api/users/:id/reset-password — issue a temporary password (FR-AUTH-06). */
router.post('/users/:id/reset-password', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    assert(user, 404, 'User not found');
    const temp = (req.body.password || '').trim() || crypto.randomBytes(4).toString('hex') + 'A1';
    assert(temp.length >= 8, 400, 'Password must be at least 8 characters');
    user.passwordHash = await bcrypt.hash(temp, 10);
    user.mustChangePassword = true;
    user.failedAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await logAudit({ user: req.user, action: 'user.reset_password', entity: 'user', entityId: user._id, detail: 'Temporary password issued; must be changed at next login (FR-AUTH-06)' });
    res.json({ ok: true, tempPassword: temp });
  } catch (err) {
    next(err);
  }
});

/* ---------------- Audit log (SRS 3.16) — Owner only (FR-AUD-03) ---------------- */

router.get('/audit', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.action) filter.action = req.query.action;
    if (req.query.entity) filter.entity = req.query.entity;
    if (req.query.userId) filter.userId = req.query.userId;
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) filter.createdAt.$gte = new Date(`${req.query.from}T00:00:00.000Z`);
      if (req.query.to) filter.createdAt.$lte = new Date(`${req.query.to}T23:59:59.999Z`);
    }
    const rows = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    res.json({ rows, count: rows.length });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
