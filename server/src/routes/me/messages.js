/**
 * /api/me/messages — member ↔ trainer messaging (MP-09)
 * GET  /           thread with assigned trainer (most recent 50)
 * POST /           send a message
 * POST /read       mark all messages in thread as read
 *
 * /api/trainer/messages — trainer reads/sends (same threadKey logic)
 * GET  /trainer/messages?memberId=   thread with a member
 * POST /trainer/messages             send a message
 */
const router = require('express').Router();
const { requireAuth, requireMember, requireRole } = require('../../middleware/auth');
const { Message, TrainerAssignment, User } = require('../../models');
const { notifyUser } = require('../../services/notify');
const { assert } = require('../../utils/validate');
const rateLimit = require('express-rate-limit');

const msgLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 30 }); // MP-09: 30/hour

function threadKey(trainerId, memberId) {
  return `${trainerId}:${memberId}`;
}

// ── Member routes ─────────────────────────────────────────────────────────────
const memberRouter = require('express').Router();
memberRouter.use(requireAuth, requireMember);

// GET /api/me/messages
memberRouter.get('/', async (req, res, next) => {
  try {
    // Find assigned trainer
    const assignment = await TrainerAssignment.findOne({
      memberId: req.member._id, status: 'active',
    });
    if (!assignment) return res.json({ messages: [], trainerName: null });

    const key = threadKey(assignment.trainerId, req.member._id);
    const messages = await Message.find({ threadKey: key })
      .sort({ createdAt: -1 }).limit(50)
      .populate('senderId', 'name role')
      .lean();

    const trainer = await User.findById(assignment.trainerId).select('name').lean();
    res.json({ messages: messages.reverse(), trainerName: trainer?.name || '' });
  } catch (err) { next(err); }
});

// POST /api/me/messages
memberRouter.post('/', msgLimit, async (req, res, next) => {
  try {
    assert((req.body.body || '').trim(), 400, 'Message body is required');
    assert(req.body.body.length <= 2000, 400, 'Message too long (max 2000 chars)');

    const assignment = await TrainerAssignment.findOne({
      memberId: req.member._id, status: 'active',
    });
    assert(assignment, 400, 'You must have an assigned trainer to send messages');

    const trainerUser = await User.findOne({ _id: { $exists: true }, memberId: { $exists: false }, role: 'trainer', _id: assignment.trainerId });
    // find trainer user account
    const trainerUserAcc = await User.findById(assignment.trainerId);
    assert(trainerUserAcc, 404, 'Trainer account not found');

    const key = threadKey(assignment.trainerId, req.member._id);
    const msg = await Message.create({
      threadKey: key,
      senderId: req.user._id,
      recipientId: trainerUserAcc._id,
      body: req.body.body.trim(),
    });

    // Notify trainer
    await notifyUser({
      userId: trainerUserAcc._id,
      type: 'message_new',
      title: 'New message',
      body: `${req.member.fullName}: ${req.body.body.slice(0, 60)}${req.body.body.length > 60 ? '…' : ''}`,
      link: `/trainer/messages?memberId=${req.member._id}`,
    });

    res.status(201).json({ message: msg });
  } catch (err) { next(err); }
});

// POST /api/me/messages/read
memberRouter.post('/read', async (req, res, next) => {
  try {
    const assignment = await TrainerAssignment.findOne({ memberId: req.member._id, status: 'active' });
    if (!assignment) return res.json({ ok: true });
    const key = threadKey(assignment.trainerId, req.member._id);
    await Message.updateMany(
      { threadKey: key, recipientId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// ── Trainer routes ─────────────────────────────────────────────────────────────
const trainerRouter = require('express').Router();
trainerRouter.use(requireAuth, requireRole('owner', 'trainer'));

// GET /api/trainer/messages/threads — assigned members with latest message & unread count
trainerRouter.get('/threads', async (req, res, next) => {
  try {
    const assignments = await TrainerAssignment.find({
      trainerId: req.user._id, status: 'active',
    }).populate('memberId', 'fullName memberCode photoUrl currentStatus').lean();

    const members = assignments.map((a) => a.memberId).filter(Boolean);
    const keys = members.map((m) => threadKey(req.user._id, m._id));

    const stats = keys.length
      ? await Message.aggregate([
          { $match: { threadKey: { $in: keys } } },
          { $sort: { createdAt: -1 } },
          {
            $group: {
              _id: '$threadKey',
              lastBody: { $first: '$body' },
              lastAt: { $first: '$createdAt' },
              unreadCount: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ['$recipientId', req.user._id] }, { $eq: ['$readAt', null] }] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ])
      : [];

    const byKey = Object.fromEntries(stats.map((s) => [s._id, s]));
    let totalUnread = 0;
    const threads = members.map((m) => {
      const s = byKey[threadKey(req.user._id, m._id)];
      const unreadCount = s?.unreadCount || 0;
      totalUnread += unreadCount;
      return {
        member: m,
        lastBody: s?.lastBody || '',
        lastAt: s?.lastAt || null,
        unreadCount,
      };
    });

    threads.sort((a, b) => {
      if (a.lastAt && b.lastAt) return new Date(b.lastAt) - new Date(a.lastAt);
      if (a.lastAt) return -1;
      if (b.lastAt) return 1;
      return a.member.fullName.localeCompare(b.member.fullName);
    });

    res.json({ threads, totalUnread });
  } catch (err) { next(err); }
});

// GET /api/trainer/messages?memberId=
trainerRouter.get('/', async (req, res, next) => {
  try {
    assert(req.query.memberId, 400, 'memberId is required');

    // Verify assignment
    if (req.user.role === 'trainer') {
      const asgn = await TrainerAssignment.findOne({
        trainerId: req.user._id, memberId: req.query.memberId, status: 'active',
      });
      assert(asgn, 403, 'This member is not assigned to you');
    }

    const key = threadKey(req.user._id, req.query.memberId);
    const messages = await Message.find({ threadKey: key })
      .sort({ createdAt: -1 }).limit(50)
      .populate('senderId', 'name role')
      .lean();

    // Mark messages sent to trainer as read
    await Message.updateMany(
      { threadKey: key, recipientId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );

    res.json({ messages: messages.reverse() });
  } catch (err) { next(err); }
});

// POST /api/trainer/messages
trainerRouter.post('/', msgLimit, async (req, res, next) => {
  try {
    assert((req.body.body || '').trim(), 400, 'Message body is required');
    assert(req.body.memberId, 400, 'memberId is required');

    if (req.user.role === 'trainer') {
      const asgn = await TrainerAssignment.findOne({
        trainerId: req.user._id, memberId: req.body.memberId, status: 'active',
      });
      assert(asgn, 403, 'This member is not assigned to you');
    }

    // Find the member's portal user
    const portalUser = await User.findOne({ memberId: req.body.memberId, role: 'member' });
    assert(portalUser, 400, 'Member has no portal account to receive messages');

    const key = threadKey(req.user._id, req.body.memberId);
    const msg = await Message.create({
      threadKey: key,
      senderId: req.user._id,
      recipientId: portalUser._id,
      body: req.body.body.trim(),
    });

    // Notify member
    await notifyUser({
      userId: portalUser._id,
      type: 'message_new',
      title: 'New message from your trainer',
      body: `${req.user.name}: ${req.body.body.slice(0, 60)}${req.body.body.length > 60 ? '…' : ''}`,
      link: '/portal/messages',
    });

    res.status(201).json({ message: msg });
  } catch (err) { next(err); }
});

module.exports = { memberRouter, trainerRouter };
