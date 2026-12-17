/**
 * /api/me — core portal routes
 * GET  /api/me/home        dashboard summary
 * GET  /api/me/card        QR payload
 * GET  /api/me/membership  subscriptions + freezes
 * GET  /api/me/attendance  check-in history, streak, %
 * GET  /api/me/payments    payment history
 * GET  /api/me/profile     own profile
 * PUT  /api/me/profile     edit limited fields
 * POST /api/me/photo       upload photo
 */
const router = require('express').Router();
const crypto = require('crypto');
const { requireAuth, requireMember } = require('../../middleware/auth');
const {
  Member, Subscription, Freeze, Payment, Attendance, MemberPlan,
  Session, MemberRequest, Notification,
} = require('../../models');
const { logAudit } = require('../../services/audit');
const { assert, isValidPhone, normalizePhone } = require('../../utils/validate');
const { today, diffDays } = require('../../utils/dates');
const { toNum } = require('../../utils/money');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const config = require('../../config');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, '..', '..', '..', config.uploadDir);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
      cb(null, `mp${Date.now()}${Math.round(Math.random() * 1e6)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpe?g|png|webp)$/i.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG/PNG/WEBP allowed'));
  },
});

// All /api/me routes require a valid member session
router.use(requireAuth, requireMember);

// ── GET /api/me/home ─────────────────────────────────────────────────────────
router.get('/home', async (req, res, next) => {
  try {
    const m = req.member;
    const now = today();

    // Active subscription summary
    const sub = m.currentSubscriptionId
      ? await Subscription.findById(m.currentSubscriptionId).lean()
      : null;
    const daysLeft = sub ? diffDays(now, sub.endDate) + 1 : 0;

    // Next upcoming session
    const nextSession = await Session.findOne({
      memberId: m._id,
      startAt: { $gte: new Date() },
      status: { $in: ['scheduled', 'confirmed'] },
    }).sort({ startAt: 1 }).lean();

    // Active workout plan
    const activePlan = await MemberPlan.findOne({ memberId: m._id, status: 'active' })
      .select('snapshot.name snapshot.goal startDate endDate').lean();

    // Pending requests count
    const pendingRequests = await MemberRequest.countDocuments({ memberId: m._id, status: 'pending' });

    // Unread notifications
    const unreadNotifs = await Notification.countDocuments({ userId: req.user._id, read: false });

    // Alerts
    const alerts = [];
    if (m.currentStatus === 'expiring_soon') alerts.push({ type: 'warning', msg: `Membership expires in ${daysLeft} day(s)` });
    if (m.currentStatus === 'expired')       alerts.push({ type: 'error',   msg: 'Membership has expired. Please renew.' });
    if (m.currentStatus === 'frozen')        alerts.push({ type: 'info',    msg: 'Membership is currently frozen.' });

    // QR payload (HMAC-signed member code, MP-07)
    const qrPayload = generateQrPayload(m.memberCode, config.jwtSecret);

    res.json({
      member: {
        _id: m._id, fullName: m.fullName, memberCode: m.memberCode,
        photoUrl: m.photoUrl, currentStatus: m.currentStatus,
        membershipEndDate: m.membershipEndDate,
      },
      subscription: sub
        ? { planName: sub.planName, startDate: sub.startDate, endDate: sub.endDate, daysLeft }
        : null,
      nextSession,
      activePlan: activePlan
        ? { name: activePlan.snapshot?.name, goal: activePlan.snapshot?.goal, startDate: activePlan.startDate }
        : null,
      alerts,
      pendingRequests,
      unreadNotifs,
      qrPayload,
    });
  } catch (err) { next(err); }
});

// ── GET /api/me/card ─────────────────────────────────────────────────────────
router.get('/card', async (req, res, next) => {
  try {
    const m = req.member;
    const qrPayload = generateQrPayload(m.memberCode, config.jwtSecret);
    res.json({
      memberCode: m.memberCode,
      fullName: m.fullName,
      photoUrl: m.photoUrl,
      currentStatus: m.currentStatus,
      membershipEndDate: m.membershipEndDate,
      branchName: m.branchId?.name || '',
      qrPayload,
    });
  } catch (err) { next(err); }
});

// ── GET /api/me/membership ───────────────────────────────────────────────────
router.get('/membership', async (req, res, next) => {
  try {
    const m = req.member;
    const [subs, freezes] = await Promise.all([
      Subscription.find({ memberId: m._id }).sort({ startDate: -1 }).lean(),
      Freeze.find({ memberId: m._id }).sort({ startDate: -1 }).lean(),
    ]);
    res.json({ member: { currentStatus: m.currentStatus, membershipEndDate: m.membershipEndDate }, subs, freezes });
  } catch (err) { next(err); }
});

// ── GET /api/me/attendance ───────────────────────────────────────────────────
router.get('/attendance', async (req, res, next) => {
  try {
    const m = req.member;
    const checkins = await Attendance.find({
      memberId: m._id, result: { $in: ['allowed', 'exception'] },
    }).sort({ scannedAt: -1 }).limit(365).lean();

    // Streak: consecutive days with at least one allowed check-in
    let streak = 0;
    if (checkins.length) {
      const days = [...new Set(checkins.map((c) => c.businessDate?.toISOString().slice(0, 10)))];
      const sorted = days.sort((a, b) => (a < b ? 1 : -1));
      const todayStr = today().toISOString().slice(0, 10);
      let cur = todayStr;
      for (const d of sorted) {
        if (d === cur) { streak++; const dt = new Date(cur); dt.setDate(dt.getDate() - 1); cur = dt.toISOString().slice(0, 10); }
        else break;
      }
    }

    // Attendance % for current month
    const now = today();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthDays = new Date(now.getUTCFullYear(), now.getUTCMonth() + 1, 0).getDate();
    const monthCheckins = checkins.filter((c) => new Date(c.scannedAt) >= monthStart).length;
    const attendancePct = Math.min(100, Math.round((monthCheckins / monthDays) * 100));

    res.json({ checkins: checkins.slice(0, 90), streak, attendancePct, totalCheckins: checkins.length });
  } catch (err) { next(err); }
});

// ── GET /api/me/payments ─────────────────────────────────────────────────────
router.get('/payments', async (req, res, next) => {
  try {
    const m = req.member;
    // Only return fields safe for the member — no internal discount reasons or staff info
    const payments = await Payment.find({ memberId: m._id, type: 'payment' })
      .sort({ paidAt: -1 }).limit(200)
      .select('receiptNo paidAt amount method voided subscriptionId')
      .populate('subscriptionId', 'planName startDate endDate')
      .lean();
    res.json({ payments });
  } catch (err) { next(err); }
});

// ── GET /api/me/profile ──────────────────────────────────────────────────────
router.get('/profile', async (req, res, next) => {
  try {
    const m = req.member;
    res.json({
      profile: {
        _id: m._id, fullName: m.fullName, memberCode: m.memberCode,
        phone: m.phone, photoUrl: m.photoUrl,
        dateOfBirth: m.dateOfBirth, gender: m.gender,
        emergencyName: m.emergencyName, emergencyPhone: m.emergencyPhone,
        joinDate: m.joinDate, branchName: m.branchId?.name || '',
      },
      preferences: { language: req.user.language, notifPrefs: req.user.notifPrefs },
    });
  } catch (err) { next(err); }
});

// ── PUT /api/me/profile ──────────────────────────────────────────────────────
router.put('/profile', async (req, res, next) => {
  try {
    const m = req.member;
    const allowed = ['phone', 'emergencyName', 'emergencyPhone', 'dateOfBirth', 'gender'];
    const before = {};
    for (const k of allowed) before[k] = m[k];

    if (req.body.phone !== undefined) {
      const phone = normalizePhone(req.body.phone);
      assert(isValidPhone(phone), 400, 'Invalid Ethiopian phone number');
      m.phone = phone;
    }
    if (req.body.emergencyName  !== undefined) m.emergencyName  = String(req.body.emergencyName).trim();
    if (req.body.emergencyPhone !== undefined) m.emergencyPhone = normalizePhone(req.body.emergencyPhone);
    if (req.body.dateOfBirth    !== undefined) m.dateOfBirth    = req.body.dateOfBirth ? new Date(req.body.dateOfBirth) : undefined;
    if (req.body.gender         !== undefined) m.gender         = req.body.gender || '';

    // User preferences
    if (req.body.language !== undefined)    req.user.language = req.body.language;
    if (req.body.notifPrefs !== undefined)  req.user.notifPrefs = { ...req.user.notifPrefs, ...req.body.notifPrefs };

    await Promise.all([m.save(), req.user.save()]);
    await logAudit({ user: req.user, action: 'member.portal_profile_update', entity: 'member', entityId: m._id, before, after: req.body });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── POST /api/me/photo ───────────────────────────────────────────────────────
router.post('/photo', upload.single('photo'), async (req, res, next) => {
  try {
    assert(req.file, 400, 'Photo file required');
    const m = req.member;
    m.photoUrl = `/files/${req.file.filename}`;
    await m.save();
    await logAudit({ user: req.user, action: 'member.portal_photo', entity: 'member', entityId: m._id });
    res.json({ photoUrl: m.photoUrl });
  } catch (err) { next(err); }
});

// ── Helper ────────────────────────────────────────────────────────────────────
function generateQrPayload(memberCode, secret) {
  const ts = Math.floor(Date.now() / 60000); // rotates every minute (MP-07)
  const sig = crypto.createHmac('sha256', secret).update(`${memberCode}:${ts}`).digest('hex').slice(0, 12);
  return `${memberCode}:${sig}`;
}

module.exports = router;
