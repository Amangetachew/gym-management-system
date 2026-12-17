const express = require('express');
const router = express.Router();
const { Notification } = require('../models');
const { requireAuth, resolveBranch } = require('../middleware/auth');

/** GET /api/notifications — paginated list for the current user (FR-NOT-01). */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    const skip = parseInt(req.query.skip) || 0;
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    const total = await Notification.countDocuments({ userId: req.user._id });
    res.json({ notifications, total });
  } catch (err) {
    next(err);
  }
});

/** GET /api/notifications/unread-count — badge count for the Bell (FR-NOT-01). */
router.get('/unread-count', requireAuth, async (req, res, next) => {
  try {
    const count = await Notification.countDocuments({ userId: req.user._id, read: false });
    res.json({ count });
  } catch (err) {
    next(err);
  }
});

/** POST /api/notifications/:id/read — mark one as read (FR-NOT-04). */
router.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateOne({ _id: req.params.id, userId: req.user._id }, { read: true, readAt: new Date() });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/notifications/read-all — mark all as read (FR-NOT-05). */
router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateMany({ userId: req.user._id, read: false }, { read: true, readAt: new Date() });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
