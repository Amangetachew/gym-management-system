/**
 * /api/me/requests — member self-service requests
 * POST /           create a request
 * GET  /           own requests
 *
 * /api/reception/requests — staff inbox (owner + receptionist)
 * GET    /reception/requests          pending list
 * POST   /reception/requests/:id/approve
 * POST   /reception/requests/:id/reject
 */
const router = require('express').Router();
const { requireAuth, requireMember, requireRole } = require('../../middleware/auth');
const { MemberRequest, Notification, User } = require('../../models');
const { assert } = require('../../utils/validate');
const { notifyUser, notifyBranchRole, notifyOwners } = require('../../services/notify');

// ── Member routes ─────────────────────────────────────────────────────────────
const memberRouter = require('express').Router();
memberRouter.use(requireAuth, requireMember);

memberRouter.get('/', async (req, res, next) => {
  try {
    const requests = await MemberRequest.find({ memberId: req.member._id })
      .sort({ createdAt: -1 }).limit(50).lean();
    res.json({ requests });
  } catch (err) { next(err); }
});

memberRouter.post('/', async (req, res, next) => {
  try {
    const { type, payload, note } = req.body;
    assert(type, 400, 'type is required');
    const allowed = ['renewal', 'freeze', 'package', 'session', 'cancel_session', 'reschedule_session', 'other'];
    assert(allowed.includes(type), 400, `type must be one of: ${allowed.join(', ')}`);

    const request = await MemberRequest.create({
      memberId: req.member._id,
      branchId: req.member.branchId._id || req.member.branchId,
      type, payload: payload || {}, note: note || '',
    });

    // Notify reception staff and owners
    await notifyBranchRole({
      User,
      branchId: req.member.branchId._id || req.member.branchId,
      roles: ['receptionist'],
      type: 'request_new',
      title: 'New member request',
      body: `${req.member.fullName} submitted a ${type} request.`,
      link: '/reception/requests',
      dedupeKey: null,
    });
    await notifyOwners({
      User, type: 'request_new', title: 'New member request',
      body: `${req.member.fullName} submitted a ${type} request.`,
      link: '/reception/requests',
    });

    res.status(201).json({ request });
  } catch (err) { next(err); }
});

// ── Reception/owner inbox ─────────────────────────────────────────────────────
const receptionRouter = require('express').Router();
receptionRouter.use(requireAuth, requireRole('owner', 'receptionist'));

receptionRouter.get('/', async (req, res, next) => {
  try {
    const filter = { branchId: req.user.branchId?._id || req.user.branchId };
    if (req.user.role === 'owner' && req.query.branchId) filter.branchId = req.query.branchId;
    if (req.query.status) filter.status = req.query.status;
    else filter.status = 'pending';

    const requests = await MemberRequest.find(filter)
      .sort({ createdAt: -1 }).limit(200)
      .populate('memberId', 'fullName memberCode phone')
      .lean();

    const count = await MemberRequest.countDocuments({ ...filter, status: 'pending' });
    res.json({ requests, pendingCount: count });
  } catch (err) { next(err); }
});

receptionRouter.post('/:id/approve', async (req, res, next) => {
  try {
    const req_ = await MemberRequest.findById(req.params.id)
      .populate('memberId', 'fullName');
    assert(req_, 404, 'Request not found');
    assert(req_.status === 'pending', 400, 'Request already handled');

    req_.status = 'approved';
    req_.handledBy = req.user._id;
    req_.handledAt = new Date();
    req_.responseNote = (req.body.responseNote || '').trim();
    await req_.save();

    // Find the member's portal user account and notify them
    const portalUser = await User.findOne({ memberId: req_.memberId._id, role: 'member' });
    if (portalUser) {
      await notifyUser({
        userId: portalUser._id,
        type: 'request_handled',
        title: 'Request approved',
        body: `Your ${req_.type} request has been approved.${req_.responseNote ? ' Note: ' + req_.responseNote : ''}`,
        link: '/portal/requests',
      });
    }

    res.json({ request: req_ });
  } catch (err) { next(err); }
});

receptionRouter.post('/:id/reject', async (req, res, next) => {
  try {
    assert((req.body.responseNote || '').trim(), 400, 'A rejection reason is required');
    const req_ = await MemberRequest.findById(req.params.id)
      .populate('memberId', 'fullName');
    assert(req_, 404, 'Request not found');
    assert(req_.status === 'pending', 400, 'Request already handled');

    req_.status = 'rejected';
    req_.handledBy = req.user._id;
    req_.handledAt = new Date();
    req_.responseNote = req.body.responseNote.trim();
    await req_.save();

    const portalUser = await User.findOne({ memberId: req_.memberId._id, role: 'member' });
    if (portalUser) {
      await notifyUser({
        userId: portalUser._id,
        type: 'request_handled',
        title: 'Request declined',
        body: `Your ${req_.type} request was declined. Reason: ${req_.responseNote}`,
        link: '/portal/requests',
      });
    }

    res.json({ request: req_ });
  } catch (err) { next(err); }
});

module.exports = { memberRouter, receptionRouter };
