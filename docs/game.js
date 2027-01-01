// Reading, streaks, points and badges. All worked out from the log, so correcting a past day corrects these too.
import { addDays, daysBetween, goalOn, progress, share, someDays, toKey, valueOn } from './logic.js';

// ---- Reading ----
// A book is { id, title, pages }. A session is { id, day, book, from, to, fin }; fin means the book was finished.
export const pagesIn = s => (s.to ? s.to - s.from + 1 : 0);
export const countsBooks = m => m.kind === 'total' && /^books?$/i.test(m.unit) && m.linked !== false;
export const isReading = m => m.kind === 'pages' || countsBooks(m);

export function bookInfo(book, sessions) {
  const mine = sessions.filter(s => s.book === book.id);
  const latest = mine.reduce((a, s) => (s.to && (!a || s.day >= a.day) ? s : a), null);
  return { ...book, at: latest?.to || 0, furthest: Math.max(0, ...mine.map(s => s.to)), read: mine.reduce((n, s) => n + pagesIn(s), 0),
    finished: mine.find(s => s.fin)?.day || '', last: mine.reduce((d, s) => (s.day > d ? s.day : d), '') };
}
// Adds what was logged as reading to the goals it counts towards.
export function withReading(h, sessions) {
  if (!isReading(h.meta)) return h;
  const log = h.meta.kind === 'pages' ? {} : { ...h.log };
  for (const s of sessions) {
    const n = h.meta.kind === 'pages' ? pagesIn(s) : s.fin ? 1 : 0;
    if (n) log[s.day] = (log[s.day] || 0) + n;
  }
  return { ...h, log };
}

// ---- Streaks ----
const BASE = { day: 2, week: 10, month: 40 }, SAVER_EVERY = { day: 7, week: 4, month: 4 }, MAX_SAVERS = 2;
export const GOAL_BONUS = 100;
const basis = m => (m.kind === 'days' || someDays(m) ? 'week' : m.kind === 'times' ? 'month' : m.kind === 'total' || m.per === 'year' ? 'pace' : m.per);
function periodEnd(unit, day) {
  if (unit === 'day') return day;
  const [y, m, d] = day.split('-').map(Number);
  return unit === 'week' ? addDays(day, (7 - new Date(Date.UTC(y, m - 1, d)).getUTCDay()) % 7) : toKey(Date.UTC(y, m, 0));
}
const periodStart = (unit, end) => (unit === 'day' ? end : unit === 'week' ? addDays(end, -6) : end.slice(0, 8) + '01');
function sum(h, from, to) { let n = 0; for (let k = from; k <= to; k = addDays(k, 1)) n += valueOn(h, k); return Math.round(n * 100) / 100; }
function daysReaching(h, pages, from, to) { let n = 0; for (let k = from; k <= to; k = addDays(k, 1)) if (valueOn(h, k) >= pages) n++; return n; }

export function streak(h, today) {
  const r = { length: 0, best: 0, bestDays: 0, savers: 0, points: 0, unit: 'week', pace: false, now: null };
  let run = 0, spent = 0;
  for (let from = h.meta.start; from <= today;) {
    let goal = goalOn(h.meta, from), end = periodEnd(basis(goal) === 'pace' ? 'month' : basis(goal), from);
    goal = goalOn(h.meta, end < today ? end : today);
    const pace = basis(goal) === 'pace', unit = pace ? 'month' : basis(goal), limit = goal.kind === 'limit';
    end = periodEnd(unit, from);
    if (unit !== r.unit) { run = 0; r.length = 0; r.unit = unit; }
    r.pace = pace;
    const over = end < today, through = over ? end : today, length = daysBetween(periodStart(unit, end), end) + 1, active = daysBetween(from, end) + 1;
    let done, need, neutral = false;
    if (pace) { // A yearly goal counts each month that ends on pace.
      const first = `${end.slice(0, 4)}-01-01`, since = h.meta.start > first ? h.meta.start : first, exact = share(goal, since, end, since);
      done = sum(h, since, through);
      need = limit ? Math.ceil(exact - 1e-9) : Math.floor(exact + 1e-9);
      neutral = need < 1 && !limit;
    } else {
      const target = someDays(goal) ? goal.days : goal.n;
      done = someDays(goal) ? daysReaching(h, goal.n, from, through) : sum(h, from, through);
      need = limit || active === length ? target : Math.ceil(target * active / length);
    }
    const hit = !neutral && (limit ? over && done <= need : done >= need);
    if (!over) r.now = { done, need, hit, limit, end };
    if (hit) {
      r.length++; run++;
      r.points += Math.round(BASE[unit] * (1 + Math.min(r.length - 1, 10) / 10));
      if (run % SAVER_EVERY[unit] === 0) r.savers = Math.min(MAX_SAVERS, r.savers + 1);
      r.best = Math.max(r.best, r.length);
      r.bestDays = Math.max(r.bestDays, r.length * { day: 1, week: 7, month: 30.4 }[unit]);
    } else if (over && !neutral && active === length && r.length) { // A part-period at the start never breaks a streak.
      run = 0;
      if (r.savers) { r.savers--; spent++; } else r.length = 0;
    }
    from = addDays(end, 1);
  }
  return { ...r, spent };
}

// ---- Points, levels and badges ----
export const LEVELS = [[0, 'Starter'], [50, 'Getting going'], [150, 'Steady'], [400, 'Consistent'], [800, 'Dedicated'], [1500, 'Committed'], [2500, 'Unstoppable'], [4000, 'Champion'], [6000, 'Legend']];
export const BADGES = [
  ['first', '🌱', 'First step', 'Log something for the first time'],
  ['run4', '🔥', 'Warming up', 'Keep a streak going for 4 weeks'],
  ['run12', '⚡', 'On a roll', 'Keep a streak going for 12 weeks'],
  ['run26', '🚀', 'Half a year', 'Keep a streak going for 26 weeks'],
  ['run52', '👑', 'All year long', 'Keep a streak going for 52 weeks'],
  ['half', '⛰️', 'Halfway there', 'Get halfway to a yearly goal'],
  ['goal', '🏆', 'Goal getter', 'Reach a yearly goal'],
  ['goal3', '🌟', 'Triple crown', 'Reach 3 yearly goals'],
  ['book1', '📖', 'The end', 'Finish a book'],
  ['book10', '📚', 'Bookworm', 'Finish 10 books'],
  ['book50', '🏛️', 'Librarian', 'Finish 50 books'],
  ['page1000', '📜', 'Page turner', 'Read 1,000 pages'],
];

// habits must already include their reading. kept holds points and badges from deleted habits.
export function score(habits, sessions, kept, today) {
  const streaks = {}, badges = new Set(kept.badges), marks = [];
  let points = kept.points, goals = 0, best = 0, half = false;
  for (const h of habits) {
    const s = streaks[h.id] = streak(h, today);
    best = Math.max(best, s.bestDays);
    for (let y = +h.meta.start.slice(0, 4); y <= +today.slice(0, 4); y++) {
      const end = `${y}-12-31`, p = progress({ ...h, meta: goalOn(h.meta, end < today ? end : today) }, y, today);
      if (p.state === 'reached') { s.points += GOAL_BONUS; goals++; }
      if (h.meta.kind === 'limit' || !p.target) continue;
      if (p.actual >= p.target / 2) half = true;
      for (const pct of [25, 50, 75, 100]) if ((p.target >= 4 || pct === 100) && p.actual >= p.target * pct / 100) marks.push({ key: `${h.id}:${y}:${pct}`, id: h.id, pct });
    }
    points += s.points;
  }
  const books = new Set(sessions.filter(s => s.fin).map(s => s.book)).size, pages = sessions.reduce((n, s) => n + pagesIn(s), 0);
  const won = { first: sessions.length || habits.some(h => Object.keys(h.log).length), run4: best >= 28, run12: best >= 84, run26: best >= 182, run52: best >= 364,
    half, goal: goals >= 1, goal3: goals >= 3, book1: books >= 1, book10: books >= 10, book50: books >= 50, page1000: pages >= 1000 };
  for (const [id, yes] of Object.entries(won)) if (yes) badges.add(id);
  const level = LEVELS.findLastIndex(([min]) => points >= min);
  return { points, level, streaks, badges, marks };
}

// ---- Checking stored data ----
export function cleanReading(data) {
  const id = x => typeof x === 'string' && /^[\w-]{1,64}$/.test(x), page = n => Number.isInteger(n) && n >= 0 && n <= 100000;
  const books = (data.books || []).map(b => {
    if (!id(b?.id) || typeof b.title !== 'string' || !b.title.trim() || !page(b.pages)) throw new Error('Unusable book');
    return { id: b.id, title: b.title.trim().slice(0, 100), pages: b.pages };
  });
  const known = new Set(books.map(b => b.id));
  const sessions = (data.sessions || []).map(s => {
    if (!id(s?.id) || !known.has(s.book) || !/^\d{4}-\d\d-\d\d$/.test(s.day) || isNaN(Date.parse(s.day)) || !page(s.from) || !page(s.to) || s.from > s.to || (s.to > 0 && s.from < 1)) throw new Error('Unusable reading entry');
    return { id: s.id, day: s.day, book: s.book, from: s.from, to: s.to, fin: s.fin === true };
  });
  return { books, sessions };
}
export function cleanGame(g) {
  const strings = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string') : []);
  return { points: Number.isFinite(g?.points) && g.points > 0 ? g.points : 0, badges: strings(g?.badges).filter(b => BADGES.some(x => x[0] === b)), seen: Array.isArray(g?.seen) ? strings(g.seen) : null };
}
