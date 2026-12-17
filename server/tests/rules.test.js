/**
 * Business-rule tests (NFR-14: subscription dates, freezes, discounts,
 * check-in). Pure functions — no database needed. Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert');

const { parseDate, endAfterMonths, addDays, daysLeft, diffDays } = require('../src/utils/dates');
const { computeStatus, freezeCovering, memberStatusFromData, effectiveRenewalStart, computeDiscount, frozenDays } = require('../src/services/subscription');
const { decideCheckIn } = require('../src/services/checkin');
const { toDecimal, toStr, format } = require('../src/utils/money');
const { isValidPhone, normalizePhone } = require('../src/utils/validate');

const D = (s) => parseDate(s);

test('BR-01: end date = start + duration - 1 day (inclusive)', () => {
  // AC: monthly plan from 1 March ends 31 March
  assert.strictEqual(endAfterMonths(D('2026-03-01'), 1).toISOString().slice(0, 10), '2026-03-31');
  // yearly from 1 Mar -> 28 Feb next year
  assert.strictEqual(endAfterMonths(D('2026-03-01'), 12).toISOString().slice(0, 10), '2027-02-28');
  // 3 months from 26 Nov -> 25 Feb
  assert.strictEqual(endAfterMonths(D('2026-11-26'), 3).toISOString().slice(0, 10), '2027-02-25');
  // month-end clamp: 31 Jan + 1 month
  assert.strictEqual(endAfterMonths(D('2026-01-31'), 1).toISOString().slice(0, 10), '2026-02-27');
});

test('BR-02: renewal while active starts the day after current end', () => {
  const current = { status: 'active', endDate: D('2026-03-31') };
  const start = effectiveRenewalStart(D('2026-03-26'), current); // renewing 5 days early (AC-06)
  assert.strictEqual(start.toISOString().slice(0, 10), '2026-04-01');
  // renewal after expiry starts on the chosen date
  const expired = { status: 'expired', endDate: D('2026-03-31') };
  const s2 = effectiveRenewalStart(D('2026-04-10'), expired);
  assert.strictEqual(s2.toISOString().slice(0, 10), '2026-04-10');
});

test('BR-13: status computed from dates', () => {
  const sub = { status: 'active', startDate: D('2026-03-01'), endDate: D('2026-03-31') };
  assert.strictEqual(computeStatus(sub, null, D('2026-03-15')), 'active');
  assert.strictEqual(computeStatus(sub, null, D('2026-03-31')), 'active'); // may enter on end date
  assert.strictEqual(computeStatus(sub, null, D('2026-04-01')), 'expired');
  assert.strictEqual(computeStatus(sub, null, D('2026-02-20')), 'scheduled');
  assert.strictEqual(computeStatus({ ...sub, status: 'cancelled' }, null, D('2026-03-15')), 'cancelled');
});

test('BR-06: freeze covers days and extension = days actually frozen', () => {
  const freeze = { startDate: D('2026-03-05'), plannedEndDate: D('2026-03-14'), actualEndDate: null };
  assert.strictEqual(freezeCovering(freeze, D('2026-03-09')) !== null, true);
  assert.strictEqual(freezeCovering(freeze, D('2026-03-15')) === null, true); // day after planned end
  // AC-07: freeze 10 days -> end date 10 days later
  assert.strictEqual(frozenDays(freeze, D('2026-03-15')), 10);
  // early return after 4 days: only 4 days added
  const f2 = { startDate: D('2026-03-05'), plannedEndDate: D('2026-03-14'), actualEndDate: null };
  assert.strictEqual(frozenDays(f2, D('2026-03-09')), 4);
  const frozenSub = { ...{ status: 'active', startDate: D('2026-03-01'), endDate: D('2026-03-31') } };
  assert.strictEqual(computeStatus(frozenSub, freeze, D('2026-03-09')), 'frozen');
});

test('Member status roll-up (FR-MEM-09)', () => {
  const subs = [{ _id: 'a', status: 'active', startDate: D('2026-03-01'), endDate: D('2026-03-31') }];
  const data = { subs, freezes: [], expiringSoonDays: 7 };
  assert.strictEqual(memberStatusFromData(data, D('2026-03-15')), 'active');
  assert.strictEqual(memberStatusFromData(data, D('2026-03-28')), 'expiring_soon'); // <= 7 days left
  assert.strictEqual(memberStatusFromData(data, D('2026-04-05')), 'expired');
  assert.strictEqual(memberStatusFromData({ subs: [], freezes: [] }, D('2026-04-05')), 'none');
  const frozenFreeze = { subscriptionId: 'a', startDate: D('2026-03-05'), plannedEndDate: D('2026-03-14'), actualEndDate: null };
  assert.strictEqual(memberStatusFromData({ subs, freezes: [frozenFreeze], expiringSoonDays: 7 }, D('2026-03-09')), 'frozen');
});

test('Check-in decisions (SRS 3.9)', () => {
  const settings = { expiringSoonDays: 7, checkinRepeatMinutes: 5 };
  const now = new Date('2026-03-15T10:00:00Z');
  const member = { active: true, fullName: 'Test' };
  const subs = [{ status: 'active', startDate: D('2026-03-01'), endDate: D('2026-03-31') }];

  // AC-04: active -> green
  const ok = decideCheckIn({ member, subs, freezes: [], settings, now });
  assert.strictEqual(ok.result, 'allowed');
  assert.strictEqual(ok.color, 'green');

  // FR-CHK-07: ends within 7 days -> orange warning
  const soon = [{ status: 'active', startDate: D('2026-03-01'), endDate: D('2026-03-20') }];
  const warn = decideCheckIn({ member, subs: soon, freezes: [], settings, now });
  assert.strictEqual(warn.color, 'orange');
  assert.ok(/ends in \d+ days/.test(warn.reason));

  // AC-05 / FR-CHK-04: expired -> red with date
  const expired = [{ status: 'expired', startDate: D('2026-02-01'), endDate: D('2026-03-10') }];
  const exp = decideCheckIn({ member, subs: expired, freezes: [], settings, now });
  assert.strictEqual(exp.result, 'refused');
  assert.ok(exp.reason.includes('expired on 2026-03-10'));

  // FR-CHK-05: frozen -> refused with freeze end
  const freeze = { subscriptionId: 'sub1', startDate: D('2026-03-05'), plannedEndDate: D('2026-03-20'), actualEndDate: null };
  const fz = decideCheckIn({ member, subs: [{ _id: 'sub1', status: 'active', startDate: D('2026-03-01'), endDate: D('2026-03-31') }], freezes: [freeze], settings, now });
  assert.strictEqual(fz.result, 'refused');
  assert.ok(fz.reason.includes('frozen'));

  // FR-CHK-06: no subscription / deactivated
  assert.strictEqual(decideCheckIn({ member, subs: [], freezes: [], settings, now }).result, 'refused');
  assert.strictEqual(decideCheckIn({ member: { active: false }, subs, freezes: [], settings, now }).result, 'refused');

  // FR-CHK-08: not found / other branch
  assert.strictEqual(decideCheckIn({ member: null, subs: [], freezes: [], settings, now }).result, 'refused');
  const other = decideCheckIn({ member, isOtherBranch: true, subs: [], freezes: [], settings, now });
  assert.ok(other.reason.includes('another branch'));

  // FR-CHK-10: duplicate within 5 minutes
  const dup = decideCheckIn({ member, subs, freezes: [], settings, now, lastAllowedAt: new Date('2026-03-15T09:57:00Z') });
  assert.strictEqual(dup.result, 'duplicate');
});

test('Discounts (FR-DSC, AC-08 support)', () => {
  const d1 = computeDiscount({ listPrice: 1000, discountType: 'percent', discountValue: 10 });
  assert.strictEqual(toStr(d1.discountAmount), '100.00');
  assert.strictEqual(toStr(d1.finalPrice), '900.00');
  const d2 = computeDiscount({ listPrice: 1000, discountType: 'amount', discountValue: 250 });
  assert.strictEqual(d2.percent, 25);
  assert.strictEqual(toStr(d2.finalPrice), '750.00');
  assert.throws(() => computeDiscount({ listPrice: 1000, discountType: 'percent', discountValue: 110 }));
  assert.throws(() => computeDiscount({ listPrice: 1000, discountType: 'amount', discountValue: 2000 }));
});

test('Money is exact decimal text, never floats (NFR-10)', () => {
  assert.strictEqual(toStr(toDecimal('999.99')), '999.99');
  assert.strictEqual(format('1234567.5'), '1,234,567.50');
  assert.throws(() => toDecimal('-5'));
  assert.strictEqual(toStr(null), '0.00');
});

test('Ethiopian phone formats (FR-LOC-06)', () => {
  assert.strictEqual(isValidPhone('0912345678'), true);
  assert.strictEqual(isValidPhone('+251912345678'), true);
  assert.strictEqual(isValidPhone('0712345678'), true);
  assert.strictEqual(isValidPhone('12345'), false);
  assert.strictEqual(normalizePhone('+251912345678'), '0912345678');
});

test('Date helpers', () => {
  assert.strictEqual(daysLeft(D('2026-03-31'), D('2026-03-31')), 1); // may enter on end date
  assert.strictEqual(daysLeft(D('2026-03-25'), D('2026-03-31')), 0);
  assert.strictEqual(diffDays(D('2026-03-01'), D('2026-03-11')), 10);
  assert.strictEqual(addDays(D('2026-03-31'), 1).toISOString().slice(0, 10), '2026-04-01');
});
