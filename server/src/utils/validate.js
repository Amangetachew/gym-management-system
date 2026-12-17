/** Small validation helpers (kept dependency-free). */

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const ET_PHONE = /^(?:\+251|0)(9|7)\d{8}$/; // 09XXXXXXXX / 07XXXXXXXX / +2519XXXXXXXX

function isValidPhone(phone) {
  return ET_PHONE.test(String(phone || '').replace(/[\s-]/g, ''));
}

function normalizePhone(phone) {
  const p = String(phone || '').replace(/[\s-]/g, '');
  if (p.startsWith('+251')) return '0' + p.slice(4);
  return p;
}

function isNonEmpty(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function assert(condition, status, message) {
  if (!condition) throw new ApiError(status, message);
}

module.exports = { ApiError, isValidPhone, normalizePhone, isNonEmpty, assert };
