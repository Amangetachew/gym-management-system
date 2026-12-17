const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const Member = require('../models/Member');
const { ApiError } = require('../utils/validate');

const COOKIE_NAME = 'gms_token';

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, branchId: user.branchId ? user.branchId.toString() : null },
    config.jwtSecret,
    { expiresIn: '12h' }
  );
}

function setAuthCookie(res, user, timeoutMinutes) {
  const token = signToken(user);
  const maxAgeMs = Math.max(5, timeoutMinutes || 30) * 60000;
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: maxAgeMs,
  });
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[COOKIE_NAME];
    if (!token) throw new ApiError(401, 'Not signed in');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch (e) {
      throw new ApiError(401, 'Session expired. Please sign in again.');
    }
    const user = await User.findById(payload.id).populate('branchId');
    if (!user) throw new ApiError(401, 'Account not found');
    if (!user.active) throw new ApiError(403, 'Account is deactivated');
    req.user = user;

    // For member role: load the linked Member record and attach to req.member.
    // Members are pinned to their branchId via member.branchId.
    if (user.role === 'member') {
      if (!user.memberId) throw new ApiError(403, 'No member profile linked to this account');
      const member = await Member.findById(user.memberId).populate('branchId');
      if (!member) throw new ApiError(403, 'Member profile not found');
      if (!member.active) throw new ApiError(403, 'Member account is deactivated');
      req.member = member;
      // For branch resolution: pin to member's branch
      if (!req.user.branchId) req.user.branchId = member.branchId;
    }

    // Sliding session — member gets longer timeout (branch setting or 24 h)
    const isStaff = user.role !== 'member';
    const timeoutMinutes = isStaff
      ? (user.branchId?.settings?.sessionTimeoutMinutes || 30)
      : (req.member?.branchId?.settings?.memberSessionTimeoutMinutes || 1440);

    if (!user.lastSeenAt || Date.now() - new Date(user.lastSeenAt).getTime() > 60000) {
      user.lastSeenAt = new Date();
      await user.save();
      setAuthCookie(res, user, timeoutMinutes);
    }
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * requireMember — must come after requireAuth.
 * Ensures role === 'member' and req.member is populated.
 * Never trust memberId from request body/query — always use req.member._id (MP-01).
 */
function requireMember(req, res, next) {
  if (!req.user || req.user.role !== 'member') {
    return next(new ApiError(403, 'Member portal access only'));
  }
  if (!req.member) {
    return next(new ApiError(403, 'No member profile linked'));
  }
  next();
}

/** Role gate for staff routes. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Not signed in'));
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'Access denied for your role'));
    }
    next();
  };
}

function resolveBranch(req) {
  const user = req.user;
  if (user.role === 'owner') {
    const requested = req.query.branchId || req.body?.branchId || 'all';
    if (!requested || requested === 'all') return { branchId: null, all: true };
    return { branchId: requested, all: false };
  }
  return { branchId: user.branchId ? user.branchId._id || user.branchId : null, all: false };
}

module.exports = { requireAuth, requireRole, requireMember, resolveBranch, setAuthCookie, signToken, COOKIE_NAME };
