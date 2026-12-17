const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../models/User');
const Member = require('../models/Member');
const Branch = require('../models/Branch');
const { setAuthCookie, requireAuth, requireRole, COOKIE_NAME } = require('../middleware/auth');
const { ApiError, normalizePhone, assert } = require('../utils/validate');
const { logAudit } = require('../services/audit');

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/** POST /api/auth/login  { identifier, password } */
router.post('/login', async (req, res, next) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) throw new ApiError(400, 'Phone/email and password are required');
    const idRaw = String(identifier).trim().toLowerCase();
    const phone = normalizePhone(identifier);
    const query = {
      $or: [{ email: idRaw }, { phone: phone }, { phone: String(identifier).trim() }],
    };
    const user = await User.findOne(query).populate('branchId');
    if (!user) throw new ApiError(401, 'Wrong credentials');

    if (!user.active) throw new ApiError(403, 'Account is deactivated. Contact the gym.');
    if (user.lockUntil && new Date(user.lockUntil) > new Date()) {
      const mins = Math.ceil((new Date(user.lockUntil) - new Date()) / 60000);
      throw new ApiError(429, `Account locked. Try again in ${mins} minute(s).`);
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      user.failedAttempts += 1;
      if (user.failedAttempts >= MAX_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
        user.failedAttempts = 0;
      }
      await user.save();
      throw new ApiError(401, 'Wrong credentials');
    }

    user.failedAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();
    user.lastSeenAt = new Date();
    await user.save();

    // For member portal: also check that linked member is not deactivated
    if (user.role === 'member' && user.memberId) {
      const member = await Member.findById(user.memberId);
      if (member && !member.active) throw new ApiError(403, 'Member account is deactivated. Contact the gym.');
    }

    const timeout = user.role === 'member'
      ? (user.branchId?.settings?.memberSessionTimeoutMinutes || 1440)
      : (user.branchId?.settings?.sessionTimeoutMinutes || 30);

    setAuthCookie(res, user, timeout);
    await logAudit({ user, action: 'auth.login', entity: 'user', entityId: user._id, ip: req.ip });

    res.json({
      user: {
        id: user._id, name: user.name, role: user.role,
        branchId: user.branchId?._id || null,
        branchName: user.branchId?.name || null,
        memberId: user.memberId || null,
        mustChangePassword: user.mustChangePassword,
        language: user.language,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  res.json({ ok: true });
});

/** GET /api/auth/me */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const u = req.user;
    const branch = u.branchId && u.branchId._id
      ? u.branchId
      : (u.branchId ? await Branch.findById(u.branchId) : null);
    res.json({
      user: {
        id: u._id, name: u.name, role: u.role,
        branchId: branch?._id || null,
        branchName: branch?.name || null,
        branchCode: branch?.code || null,
        memberId: u.memberId || null,
        mustChangePassword: u.mustChangePassword,
        language: u.language,
      },
      settings: branch?.settings || null,
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/change-password */
router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) throw new ApiError(400, 'Both passwords are required');
    if (String(newPassword).length < 8) throw new ApiError(400, 'New password must be at least 8 characters');
    const ok = await bcrypt.compare(currentPassword, req.user.passwordHash);
    if (!ok) throw new ApiError(401, 'Current password is wrong');
    req.user.passwordHash = await bcrypt.hash(newPassword, 10);
    req.user.mustChangePassword = false;
    await req.user.save();
    await logAudit({ user: req.user, action: 'auth.change_password', entity: 'user', entityId: req.user._id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/portal/create  { memberId }
 * Reception/owner creates a portal account for a member.
 * Returns the temp password (shown once).
 */
router.post('/portal/create', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { memberId } = req.body || {};
    assert(memberId, 400, 'memberId is required');

    const member = await Member.findById(memberId).populate('branchId');
    assert(member, 404, 'Member not found');
    assert(member.active, 400, 'Cannot create portal account for a deactivated member');

    // Check no existing portal user for this member
    const existing = await User.findOne({ memberId, role: 'member' });
    if (existing) throw new ApiError(409, 'Portal account already exists for this member');

    const tempPassword = crypto.randomBytes(4).toString('hex') + 'A1';
    const user = await User.create({
      name: member.fullName,
      phone: member.phone,
      passwordHash: await bcrypt.hash(tempPassword, 10),
      role: 'member',
      memberId: member._id,
      branchId: member.branchId._id || member.branchId,
      mustChangePassword: true,
      active: true,
    });

    member.portalEnabled = true;
    member.portalActivatedAt = new Date();
    await member.save();

    await logAudit({
      user: req.user, action: 'portal.create_account', entity: 'user', entityId: user._id,
      after: { memberId, name: member.fullName, phone: member.phone }, ip: req.ip,
    });

    res.status(201).json({ ok: true, tempPassword, userId: user._id });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/portal/disable  { memberId }
 * Reception/owner disables portal access.
 */
router.post('/portal/disable', requireAuth, requireRole('owner', 'receptionist'), async (req, res, next) => {
  try {
    const { memberId } = req.body || {};
    assert(memberId, 400, 'memberId is required');
    const user = await User.findOne({ memberId, role: 'member' });
    assert(user, 404, 'Portal account not found');
    user.active = false;
    await user.save();
    const member = await Member.findById(memberId);
    if (member) { member.portalEnabled = false; await member.save(); }
    await logAudit({ user: req.user, action: 'portal.disable_account', entity: 'user', entityId: user._id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
