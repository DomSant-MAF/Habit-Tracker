// Dates and pace. No browser features here, so tests can run it directly.
const DAY = 86400000;
export const toMs = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const toKey = ms => new Date(ms).toISOString().slice(0, 10);
export const addDays = (key, n) => toKey(toMs(key) + n * DAY);
export const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);
export const localKey = (d = new Date()) => toKey(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
export const validKey = k => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && !isNaN(toMs(k)) && toKey(toMs(k)) === k;
const round = n => Math.round(n * 100) / 100;

/* A habit is { id, meta, log }.
   meta: { kind, name, n, per, unit, category, start, linked, was }
     kind 'days'  - done on n days per week        kind 'times' - done n times per month
     kind 'pages' - read n pages per day, week, month or year
     kind 'total' - reach n units by 31 December   kind 'limit' - no more than n per week, month or year
   linked: whether a goal counted in books includes books finished in the reading log
   was:  earlier goals, as [{ to, n, per }], so past streaks keep the goal they were earned with
   log:  { 'YYYY-MM-DD': amount } */

export const valueOn = (h, key) => h.log[key] || 0;

// The share of the goal that falls between two dates (inclusive), within one year.
export function share(meta, from, to, yearStart) {
  if (to < from) return 0;
  const days = daysBetween(from, to) + 1;
  const per = meta.kind === 'days' ? 'week' : meta.kind === 'times' ? 'month' : meta.kind === 'total' ? 'year' : meta.per;
  if (per === 'day') return meta.n * days;
  if (per === 'week') return meta.n * days / 7;
  if (per === 'year') return meta.n * days / (daysBetween(yearStart, `${yearStart.slice(0, 4)}-12-31`) + 1);
  let sum = 0;
  for (let k = from; k <= to;) {
    const [y, m] = k.split('-').map(Number);
    const last = toKey(Date.UTC(y, m, 0)), stop = last < to ? last : to;
    sum += meta.n * (daysBetween(k, stop) + 1) / Number(last.slice(8));
    k = addDays(last, 1);
  }
  return sum;
}

export function progress(h, year, today) {
  const { meta } = h, first = `${year}-01-01`, end = `${year}-12-31`;
  if (meta.start > end) return { state: 'inactive' };
  const start = meta.start > first ? meta.start : first;
  const limit = meta.kind === 'limit', days = daysBetween(start, end) + 1;
  const exact = share(meta, start, end, start);
  const target = meta.kind === 'total' ? meta.n : limit ? Math.round(exact) : Math.max(1, Math.round(exact));

  const months = Array.from({ length: 12 }, (_, i) => {
    const a = `${year}-${String(i + 1).padStart(2, '0')}-01`, b = toKey(Date.UTC(year, i + 1, 0));
    return { key: a, target: share(meta, a > start ? a : start, b, start), actual: 0 };
  });
  let actual = 0, last = null;
  for (const [k, v] of Object.entries(h.log)) {
    if (!v || k < start || k > end || k > today) continue;
    actual += v;
    months[Number(k.slice(5, 7)) - 1].actual += v;
    if (!last || k > last) last = k;
  }
  actual = round(actual);
  months.forEach(m => { m.actual = round(m.actual); });
  const base = { start, days, target, actual, months, last };
  if (today < start) return { ...base, state: 'upcoming', expected: 0 };

  const over = today > end;
  // Today counts towards a limit straight away, but never against a goal until it has passed.
  const through = over ? end : limit ? today : addDays(today, -1);
  const elapsed = Math.max(0, daysBetween(start, through) + 1);
  const expected = over ? target : Math.min(target, share(meta, start, through, start));
  const left = Math.max(0, round(target - actual));

  if (limit) {
    const allowed = Math.ceil(expected - 1e-9), result = { ...base, elapsed, expected: allowed, left };
    if (actual > target) return { ...result, state: over ? 'missed' : 'exceeded' };
    if (over) return { ...result, state: 'reached' };
    if (actual <= allowed) return { ...result, state: 'ontrack' };
    return { ...result, state: actual - allowed <= Math.max(1, allowed * 0.15) ? 'slipping' : 'behind' };
  }
  // Whole units, so nobody is behind by a third of a workout.
  const due = Math.floor(expected + 1e-9);
  const daysLeft = over ? 0 : daysBetween(today, end) + (valueOn(h, today) ? 0 : 1);
  const best = meta.kind === 'days' ? Math.min(1, (actual + daysLeft) / target) : 1;
  const result = { ...base, elapsed, expected: due, left, daysLeft, best };
  if (left === 0) return { ...result, state: 'reached' };
  if (over) return { ...result, state: 'missed' };
  if (best < 0.9) return { ...result, state: 'unreachable' };
  if (actual >= due) return { ...result, state: 'ontrack' };
  return { ...result, state: actual >= due * 0.85 || due - actual <= 1 ? 'slipping' : 'behind' };
}

export const onTrack = p => p.state === 'ontrack' || p.state === 'reached';

const KINDS = ['days', 'times', 'total', 'limit', 'pages'], PERS = { limit: ['week', 'month', 'year'], pages: ['day', 'week', 'month', 'year'] };
const text = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

// Returns a safe copy of a stored habit, or throws if it cannot be used.
export function cleanHabit(h) {
  const m = h?.meta, n = m?.n;
  const max = m?.kind === 'days' ? 7 : 1e9;
  if (typeof h?.id !== 'string' || !/^[\w-]{1,64}$/.test(h.id) || !text(m?.name, 60) || !KINDS.includes(m.kind) || !validKey(m.start) ||
      !Number.isFinite(n) || n > max || n < 0 || (n === 0 && m.kind !== 'limit') ||
      (PERS[m.kind] && !PERS[m.kind].includes(m.per))) throw new Error('Unusable habit');
  const was = (Array.isArray(m.was) ? m.was : []).filter(w => validKey(w?.to) && Number.isFinite(w.n) && w.n >= 0 && (!PERS[m.kind] || PERS[m.kind].includes(w.per)))
    .map(w => ({ to: w.to, n: w.n, per: PERS[m.kind] ? w.per : '' }));
  const log = {};
  for (const [k, v] of Object.entries(h.log || {})) {
    if (!validKey(k) || !Number.isFinite(v) || v < 0) throw new Error('Unusable entry');
    if (v) log[k] = v;
  }
  return { id: h.id, meta: {
    kind: m.kind, name: text(m.name, 60), n, per: PERS[m.kind] ? m.per : '', unit: m.kind === 'total' ? text(m.unit, 20) || 'units' : '',
    category: text(m.category, 30), start: m.start, linked: m.linked !== false, was,
  }, log };
}
