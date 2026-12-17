const AuditLog = require('../models/AuditLog');

/** Append-only audit entry (FR-AUD-01). Never updated or deleted. */
async function logAudit({ user, branchId, action, entity, entityId, before, after, detail = '', ip = '' }) {
  await AuditLog.create({
    userId: user?._id,
    userName: user?.name || 'system',
    userRole: user?.role || 'system',
    branchId: branchId || user?.branchId?._id || user?.branchId || null,
    action,
    entity,
    entityId: entityId || undefined,
    before: before || undefined,
    after: after || undefined,
    detail,
    ip,
  });
}

module.exports = { logAudit };
