const Notification = require('../models/Notification');

/** Create one in-app notification. dedupeKey prevents duplicate daily alerts. */
async function notifyUser({ userId, type, title, body = '', link = '', dedupeKey = null }) {
  if (dedupeKey) {
    const existing = await Notification.findOne({ userId, dedupeKey }).lean();
    if (existing) return null;
  }
  return Notification.create({ userId, type, title, body, link, dedupeKey });
}

/** Notify every Owner (they see both branches). */
async function notifyOwners({ type, title, body = '', link = '', dedupeKey = null, User }) {
  const owners = await User.find({ role: 'owner', active: true }).select('_id').lean();
  await Promise.all(owners.map((o) => notifyUser({ userId: o._id, type, title, body, link, dedupeKey })));
}

/** Notify all active users of a role in a branch. */
async function notifyBranchRole({ branchId, roles, type, title, body = '', link = '', dedupeKey = null, User }) {
  const users = await User.find({ role: { $in: roles }, active: true, branchId }).select('_id').lean();
  await Promise.all(users.map((u) => notifyUser({ userId: u._id, type, title, body, link, dedupeKey })));
}

module.exports = { notifyUser, notifyOwners, notifyBranchRole };
