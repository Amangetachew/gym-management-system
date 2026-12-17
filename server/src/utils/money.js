/**
 * Money helpers. Money is stored as Mongoose Decimal128 and moved around as
 * strings with exactly 2 decimals. Never binary floats (NFR-10).
 */

const mongoose = require('mongoose');

/** Parse a user-entered amount into a Decimal128. Throws on invalid/negative. */
function toDecimal(input, { allowZero = true } = {}) {
  const n = typeof input === 'number' ? input : parseFloat(String(input).replace(/,/g, ''));
  if (!isFinite(n)) throw new Error('Invalid amount');
  if (n < 0) throw new Error('Amount cannot be negative');
  if (!allowZero && n === 0) throw new Error('Amount must be greater than zero');
  const rounded = Math.round(n * 100) / 100;
  return mongoose.Types.Decimal128.fromString(rounded.toFixed(2));
}

/** Decimal128 | number | string -> '1234.56' string. */
function toStr(v) {
  if (v === null || v === undefined) return '0.00';
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return isFinite(n) ? n.toFixed(2) : '0.00';
  }
  if (typeof v === 'number') return v.toFixed(2);
  if (v && typeof v.toString === 'function') {
    const n = parseFloat(v.toString());
    return isFinite(n) ? n.toFixed(2) : '0.00';
  }
  return '0.00';
}

/** For the client: decimal as number rounded to 2dp (display only). */
function toNum(v) {
  return parseFloat(toStr(v));
}

/** 1234.5 -> '1,234.50' for display. */
function format(v) {
  const s = toStr(v);
  const [int, dec] = s.split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + dec;
}

function addDecimals(a, b) {
  return toNum(a) + toNum(b);
}

module.exports = { toDecimal, toStr, toNum, format, addDecimals };
