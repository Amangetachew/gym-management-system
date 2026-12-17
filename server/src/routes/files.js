const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const { Member, Payment, Branch } = require('../models');
const { requireAuth } = require('../middleware/auth');
const config = require('../config');

/**
 * GET /api/files/:name — authenticated file access for photos, screenshots
 * and branch logos. Files are never publicly listed (SRS 4.3, NFR-09):
 * access is allowed only when the file belongs to the user's branch.
 */
router.get('/:name', requireAuth, async (req, res, next) => {
  try {
    const name = String(req.params.name).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!name || name.includes('..')) return next(new Error('Bad file name'));
    const filePath = path.join(__dirname, '..', '..', config.uploadDir, name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });

    // Branch check: find who references this file.
    let owningBranchId = null;
    const member = await Member.findOne({ photoUrl: `/files/${name}` }).select('branchId');
    if (member) owningBranchId = member.branchId;
    if (!owningBranchId) {
      const payment = await Payment.findOne({ screenshotUrl: `/files/${name}` }).select('branchId');
      if (payment) owningBranchId = payment.branchId;
    }
    if (!owningBranchId) {
      const branch = await Branch.findOne({ 'settings.logoUrl': `/files/${name}` }).select('_id');
      if (branch) owningBranchId = branch._id;
    }
    if (!owningBranchId) return res.status(404).json({ error: 'File not found' });
    if (req.user.role !== 'owner' && String(req.user.branchId?._id || req.user.branchId) !== String(owningBranchId)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
