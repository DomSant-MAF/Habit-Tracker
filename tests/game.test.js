import test from 'node:test';
import assert from 'node:assert/strict';
import { bookInfo, cleanReading, score, streak, withReading } from '../docs/game.js';
import { addDays, cleanHabit, progress } from '../docs/logic.js';
// 4 January 2027 is a Monday.
const make = (meta, log = {}) => cleanHabit({ id: 'h1', meta: { name: 'Test', start: '2027-01-04', unit: 'books', per: 'week', ...meta }, log });
const weeks = (hits, n = 3) => Object.fromEntries(hits.flatMap(w => Array.from({ length: n }, (_, i) => [addDays('2027-01-04', w * 7 + i), 1])));
const ex = (log, more) => make({ kind: 'days', n: 3, ...more }, log);

test('a weekly streak grows each week and the current week never breaks it', () => {
  const s = streak(ex(weeks([0, 1])), '2027-01-20');
  assert.equal(s.length, 2); assert.equal(s.points, 21); assert.equal(s.now.hit, false);
  assert.equal(streak(ex(weeks([0, 1, 2])), '2027-01-20').length, 3);
});
test('a miss resets the streak but keeps the points', () => {
  const s = streak(ex(weeks([0, 1])), '2027-01-26');
  assert.equal(s.length, 0); assert.equal(s.points, 21); assert.equal(s.best, 2);
});
test('a saver covers one miss, then is gone', () => {
  const s = streak(ex(weeks([0, 1, 2, 3, 5])), '2027-02-14');
  assert.equal(s.length, 5); assert.equal(s.savers, 0); assert.equal(s.spent, 1);
  assert.equal(streak(ex(weeks([0, 1, 2, 3])), '2027-02-15').length, 0);
});
test('a part week at the start helps if met and never hurts', () => {
  const s = log => streak(ex(log, { start: '2027-01-08' }), '2027-01-12');
  assert.equal(s({}).length, 0);
  assert.equal(s({ '2027-01-08': 1, '2027-01-09': 1 }).length, 1);
});
test('limits count once the week is over', () => {
  const l = log => make({ kind: 'limit', n: 2, per: 'week' }, log);
  assert.equal(streak(l(), '2027-01-10').length, 0);
  assert.equal(streak(l(), '2027-01-11').length, 1);
  assert.equal(streak(l({ '2027-01-05': 3 }), '2027-01-11').length, 0);
});
test('yearly goals count months that end on pace', () => {
  const b = log => make({ kind: 'total', n: 12, start: '2027-01-01' }, log);
  assert.equal(streak(b({ '2027-01-20': 1, '2027-02-20': 1 }), '2027-03-10').length, 3);
  assert.equal(streak(b({ '2027-01-20': 1 }), '2027-04-10').length, 0);
});
test('raising a goal keeps the streak earned under the old one', () => {
  const s = streak(ex(weeks([0, 1]), { n: 5, was: [{ to: '2027-01-19', n: 3, per: '' }] }), '2027-01-20');
  assert.equal(s.length, 2); assert.equal(s.now.need, 5);
});
const reading = cleanReading({ books: [{ id: 'a', title: 'A', pages: 50 }, { id: 'b', title: 'B', pages: 0 }], sessions: [
  { id: '1', day: '2027-01-04', book: 'a', from: 1, to: 30 }, { id: '2', day: '2027-01-04', book: 'b', from: 11, to: 20 }, { id: '3', day: '2027-01-05', book: 'a', from: 31, to: 50, fin: true }] });
test('pages from several books add up and finished books count', () => {
  const pages = withReading(make({ kind: 'pages', n: 20, per: 'day' }), reading.sessions);
  assert.deepEqual(pages.log, { '2027-01-04': 40, '2027-01-05': 20 });
  assert.equal(streak(pages, '2027-01-05').length, 2);
  assert.deepEqual(withReading(make({ kind: 'total', n: 50 }, { '2027-01-05': 1 }), reading.sessions).log, { '2027-01-05': 2 });
  assert.deepEqual(withReading(make({ kind: 'total', n: 50, unit: 'km' }), reading.sessions).log, {});
  assert.equal(bookInfo(reading.books[0], reading.sessions).finished, '2027-01-05');
  assert.equal(bookInfo(reading.books[1], reading.sessions).at, 20);
});
test('score gives goal bonus, milestones, badges and keeps points from deleted habits', () => {
  const h = make({ kind: 'total', n: 4, unit: 'km', start: '2027-01-01' }, { '2027-01-04': 4 }), g = score([h], [], { points: 30, badges: ['book1'] }, '2027-01-10');
  assert.equal(g.points, 100 + 30 + g.streaks.h1.points - 100);
  assert.deepEqual(g.marks.map(m => m.pct), [25, 50, 75, 100]);
  for (const b of ['first', 'half', 'goal', 'book1']) assert.ok(g.badges.has(b), b);
});
test('damaged reading data is refused and old data still loads', () => {
  assert.deepEqual(cleanReading({}), { books: [], sessions: [] });
  for (const bad of [{ from: 9, to: 2 }, { book: 'zzz' }, { day: 'x' }, { from: 0, to: 5 }]) assert.throws(() => cleanReading({ books: reading.books, sessions: [{ ...reading.sessions[0], ...bad }] }));
});
test('pages on some days a week count the days that reach the pages', () => {
  const goal = (log, more) => make({ kind: 'pages', n: 50, per: 'day', days: 5, ...more }, log), d = i => addDays('2027-01-04', i);
  const five = { [d(0)]: 50, [d(1)]: 60, [d(2)]: 50, [d(4)]: 50, [d(6)]: 90, [d(3)]: 49 };
  let s = streak(goal(five), '2027-01-11');
  assert.equal(s.length, 1); assert.equal(s.unit, 'week'); assert.equal(s.points, 10);
  assert.equal(streak(goal({ [d(0)]: 250 }), '2027-01-11').length, 0);
  const p = progress(goal(five), 2027, '2027-01-11');
  assert.equal(p.actual, 5); assert.equal(p.target, Math.round(5 * 362 / 7)); assert.equal(p.state, 'ontrack');
  // Changing from every day to 5 days a week today keeps the daily streak's points.
  const daily = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [d(i), 50]));
  const before = streak(goal(daily, { days: 7 }), '2027-01-11').points;
  assert.equal(streak(goal(daily, { was: [{ to: '2027-01-10', n: 50, per: 'day', days: 7 }] }), '2027-01-11').points, before);
  assert.equal(make({ kind: 'pages', n: 5, per: 'week', days: 3 }).meta.days, 7);
});
