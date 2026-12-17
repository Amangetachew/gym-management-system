/**
 * Date helpers. All subscription/attendance date-only logic runs on the
 * Africa/Addis_Ababa business day (UTC+3, no DST) while storage uses UTC.
 * Rule BR-01: end date = start + duration - 1 day (end date is inclusive).
 */

const OFFSET_MS = (parseInt(process.env.TZ_OFFSET_HOURS || '3', 10) || 3) * 3600 * 1000;

/** Current moment in Addis Ababa as a Date (shifted, for date-part extraction). */
function nowLocal() {
  return new Date(Date.now() + OFFSET_MS);
}

/** The business "today" as a UTC-midnight Date. */
function today() {
  const d = nowLocal();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Parse 'YYYY-MM-DD' (or a Date) to UTC-midnight Date. Invalid -> null. */
function parseDate(input) {
  if (!input) return null;
  if (input instanceof Date) return isNaN(input) ? null : stripTime(input);
  const s = String(input).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return isNaN(d) ? null : d;
}

function stripTime(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** 'YYYY-MM-DD' business-day string of a Date (interpreted in Addis time). */
function isoDay(d) {
  const shifted = new Date(d.getTime() + OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

function addDays(d, n) {
  return new Date(d.getTime() + n * 86400000);
}

function diffDays(a, b) {
  // whole days from a to b (positive if b is later)
  return Math.round((stripTime(b).getTime() - stripTime(a).getTime()) / 86400000);
}

/**
 * Inclusive end date after adding `months` months to `start`.
 * BR-01: monthly plan from 1 March ends 31 March. Preserves end-of-month
 * clamping (31 Jan + 1 month -> 28/29 Feb, end = 27/28 Feb... we clamp to
 * last day of the target month).
 */
function endAfterMonths(start, months) {
  const s = stripTime(start);
  const targetMonthIndex = s.getUTCMonth() + months;
  const year = s.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const month = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); // days in target month
  const day = Math.min(s.getUTCDate(), lastDay);
  return addDays(new Date(Date.UTC(year, month, day)), -1); // inclusive end
}

/** End date = start + validityDays - 1 (inclusive last day). */
function endAfterDays(start, days) {
  return addDays(stripTime(start), days - 1);
}

/** Days left including today, 0 when past. */
function daysLeft(endDate, from) {
  const fromD = from ? stripTime(from) : today();
  return Math.max(0, diffDays(fromD, endDate) + 1);
}

function isSameOrBefore(a, b) {
  return stripTime(a).getTime() <= stripTime(b).getTime();
}

function monthStart(d) {
  const s = stripTime(d || today());
  return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1));
}

module.exports = {
  nowLocal,
  today,
  parseDate,
  stripTime,
  isoDay,
  addDays,
  diffDays,
  endAfterMonths,
  endAfterDays,
  daysLeft,
  isSameOrBefore,
  monthStart,
};
