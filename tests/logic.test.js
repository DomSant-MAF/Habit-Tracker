import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, cleanHabit, progress } from '../docs/logic.js';

const make = (meta, log = {}) => cleanHabit({ id: 'h1', meta: { name: 'Test', category: '', start: '2027-01-01', unit: 'books', per: 'week', ...meta }, log });
const run = (from, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(from, i), 1]));
const state = (h, today, year = 2027) => progress(h, year, today).state;
const daily = log => make({ kind: 'days', n: 7 }, log), books = log => make({ kind: 'total', n: 24 }, log);

test('yearly targets, including leap years and part years', () => {
  assert.equal(progress(daily(), 2027, '2027-01-01').target, 365);
  assert.equal(progress(daily(), 2028, '2028-01-01').target, 366);
  assert.equal(progress(make({ kind: 'times', n: 2 }), 2027, '2027-01-01').target, 24);
  assert.equal(progress(make({ kind: 'times', n: 2, start: '2027-07-01' }), 2027, '2027-07-01').target, 12);
  assert.equal(progress(make({ kind: 'limit', n: 2, per: 'week' }), 2027, '2027-01-01').target, 104);
  assert.equal(progress(make({ kind: 'total', n: 24, start: '2027-07-01' }), 2027, '2027-07-01').target, 24);
});
test('today does not count against a goal until it is over', () => {
  assert.equal(state(daily(), '2027-01-01'), 'ontrack');
  assert.equal(state(daily(run('2027-01-01', 9)), '2027-01-10'), 'ontrack');
  assert.equal(state(daily(run('2027-01-01', 8)), '2027-01-10'), 'slipping');
});
test('days per week goals become out of reach only when well short', () => {
  assert.equal(state(daily(run('2027-01-01', 5)), '2027-01-31'), 'behind');
  assert.equal(state(daily(run('2027-01-01', 5)), '2027-03-31'), 'unreachable');
});
test('yearly totals slip, then fall behind', () => {
  assert.equal(state(books({ '2027-03-01': 12 }), '2027-07-02'), 'ontrack');
  assert.equal(state(books({ '2027-03-01': 10 }), '2027-07-02'), 'slipping');
  assert.equal(state(books({ '2027-03-01': 5 }), '2027-07-02'), 'behind');
  assert.equal(state(books({ '2027-03-01': 24 }), '2028-01-01'), 'reached');
  assert.equal(state(books({ '2027-03-01': 23 }), '2028-01-01'), 'missed');
});
test('limits: nothing logged is a success', () => {
  const l = (n, log, per = 'week') => make({ kind: 'limit', n, per }, log);
  assert.equal(state(l(2), '2027-06-01'), 'ontrack');
  assert.equal(state(l(2), '2028-01-01'), 'reached');
  assert.equal(state(l(2, { '2027-01-01': 1 }), '2027-01-01'), 'ontrack');
  assert.equal(state(l(2, { '2027-01-01': 6 }), '2027-01-01'), 'behind');
  assert.equal(state(l(0), '2027-06-01'), 'ontrack');
  assert.equal(state(l(0, { '2027-01-05': 1 }), '2027-06-01'), 'exceeded');
  assert.equal(state(l(5, { '2027-01-05': 6 }, 'year'), '2028-01-01'), 'missed');
});
test('monthly breakdown adds up', () => {
  const p = progress(make({ kind: 'times', n: 2 }, { '2027-02-03': 2, '2027-02-04': 1 }), 2027, '2027-06-01');
  assert.equal(p.months[1].actual, 3);
  assert.equal(Math.round(p.months.reduce((s, m) => s + m.target, 0)), 24);
});
test('years are separate and start dates respected', () => {
  const h = make({ kind: 'days', n: 7, start: '2027-12-25' }, run('2027-12-25', 10));
  assert.equal(state(h, '2028-01-03'), 'reached');
  assert.equal(progress(h, 2028, '2028-01-03').actual, 3);
  assert.equal(state(h, '2028-01-03', 2026), 'inactive');
  assert.equal(state(h, '2027-12-01'), 'upcoming');
});
test('damaged data is refused', () => {
  for (const bad of [{ start: '2027-02-30' }, { n: 0 }, { n: 8, kind: 'days' }, { name: ' ' }, { kind: 'x' }, { kind: 'limit', n: 1, per: 'day' }])
    assert.throws(() => make({ kind: 'total', n: 24, ...bad }));
  assert.throws(() => books({ 'not-a-day': 1 }));
});
