import { addDays, daysBetween, localKey, onTrack, progress, someDays, toKey, toMs, validKey, valueOn } from './logic.js';
import { LEVELS, BADGES, bookInfo, countsBooks, isReading, pagesIn, score, withReading } from './game.js';
import { celebrate, esc, growBars, num, plural, rewardsView, saverText, shelf, streakText } from './rewards.js';
import { addSession, all, backupDay, cleanData, load, onChange, remove, removeBook, removeSession, restore, saveBook, saveEntry, saveMeta, saveSeen, setBackupDay, snapshot, store } from './store.js';

const $ = id => document.getElementById(id);
const nice = (key, opts = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(toMs(key)).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });

let today = localKey(), day = today, view = 'today', editing = null, game;
const habitsNow = () => all().map(h => withReading(h, store.sessions));
const scoreNow = () => score(habitsNow(), store.sessions, store.game, today);
const books = () => store.books.map(b => bookInfo(b, store.sessions));
const finishedIn = y => books().filter(b => b.finished.startsWith(y + '-')).sort((a, b) => a.finished.localeCompare(b.finished));
let year = +today.slice(0, 4);

const LABEL = {
  reached: ['Goal reached', 'good'], ontrack: ['On track', 'good'], slipping: ['Slightly behind', 'warn'], behind: ['Behind', 'bad'],
  unreachable: ['Out of reach this year', 'bad'], missed: ['Goal missed', 'bad'], exceeded: ['Over your limit for the year', 'bad'], upcoming: ['Not started yet', 'muted'],
};
const LIMIT_LABEL = { ontrack: 'Within your limit', reached: 'Stayed within your limit', slipping: 'Slightly over', behind: 'Over your limit so far', missed: 'Went over your limit' };
const label = (h, p) => h.meta.kind === 'limit' && h.meta.n === 0 && onTrack(p) ? [p.actual ? 'On track' : 'None so far', 'good'] : [(h.meta.kind === 'limit' && LIMIT_LABEL[p.state]) || LABEL[p.state][0], LABEL[p.state][1]];
// What a goal counts: pages a day on some days a week is counted in days.
const kindOf = m => (someDays(m) ? 'days' : m.kind);
const amount = (h, n) => someDays(h.meta) ? plural(n, 'day') : h.meta.kind === 'total' ? `${num(n)} ${h.meta.unit}` : h.meta.kind === 'pages' ? plural(n, 'page') : plural(n, h.meta.kind === 'days' ? 'day' : 'time');

function goalText({ kind, n, per, unit, days }) {
  if (kind === 'days') return n === 7 ? 'Every day' : `${plural(n, 'day')} a week`;
  if (kind === 'times') return `${plural(n, 'time')} a month`;
  if (kind === 'total') return `${num(n)} ${unit} in the year`;
  if (kind === 'pages') return `${plural(n, 'page')} a ${per}${days < 7 ? `, ${plural(days, 'day')} a week` : ''}`;
  return n === 0 ? 'Avoid completely' : `No more than ${num(n)} a ${per}`;
}
function advice(h, p) {
  if (p.state === 'upcoming') return `Starts ${nice(p.start)}.`;
  if (h.meta.kind === 'limit') {
    if (p.target === 0 || h.meta.n === 0) {
      if (!p.last) return `None since ${nice(p.start)}.`;
      return `Last time was ${nice(p.last)}${year === +today.slice(0, 4) ? `, ${plural(daysBetween(p.last, today), 'day')} ago` : ''}.`;
    }
    if (p.state === 'missed' || p.state === 'exceeded') return `${num(p.actual - p.target)} over your yearly limit of ${num(p.target)}.`;
    if (p.state === 'reached') return `${num(p.left)} under your limit.`;
    if (p.actual > p.expected) return `${num(p.actual - p.expected)} more than planned by now. ${num(p.left)} left for the rest of the year.`;
    return `${num(p.left)} left for the rest of the year.`;
  }
  if (p.state === 'reached') return p.actual > p.target ? `You beat your goal by ${amount(h, p.actual - p.target)}.` : 'You hit your goal exactly.';
  if (p.state === 'missed') return `Finished ${amount(h, p.left)} short, at ${Math.floor(p.actual / p.target * 100)}% of your goal.`;
  if (kindOf(h.meta) === 'days' && p.left > p.daysLeft) return `The most you can still finish with is ${Math.floor(p.best * 100)}% of your goal.`;
  if (p.daysLeft < 7) return `${amount(h, p.left)} to go by 31 December.`;
  const up = n => Math.ceil(n * 10 - 1e-9) / 10, week = p.left / p.daysLeft * 7, month = p.left / p.daysLeft * 365 / 12;
  const rate = kindOf(h.meta) === 'days' || (h.meta.kind !== 'times' && week >= 1) ? `${amount(h, up(week))} a week` : `${amount(h, up(month))} a month`;
  const finish = p.elapsed >= 14 ? ` At your pace so far, you'd finish the year on about ${num(Math.round(p.actual / p.elapsed * p.days))}.` : '';
  return `Average ${rate} from here to reach your goal.${finish}`;
}

function grouped(habits) {
  const groups = new Map();
  for (const h of [...habits].sort((a, b) => a.meta.name.localeCompare(b.meta.name))) {
    const c = h.meta.category;
    groups.set(c, [...(groups.get(c) || []), h]);
  }
  return [...groups].sort(([a], [b]) => (a === '') - (b === '') || a.localeCompare(b));
}

// ---- Today ----
function logger(h) {
  const v = valueOn(h, day), id = h.id, name = esc(h.meta.name);
  if (day < h.meta.start) return `<p class="muted logger later">Starts ${nice(h.meta.start)}</p>`;
  if (h.meta.kind === 'days') return `<button class="logger ${v ? 'primary' : ''}" data-f="${id}-tick" data-act="tick" aria-pressed="${!!v}" aria-label="${name} done">${v ? '✓ Done' : 'Mark done'}</button>`;
  if (isReading(h.meta) && !store.habits[id].log[day]) return `<button class="logger" data-f="${id}-read" data-act="read" aria-label="Log reading for ${name}">Log reading</button>`;
  if (h.meta.kind === 'total') return `<form class="logger amount"><input type="number" min="0" step="any" inputmode="decimal" aria-label="${name}, ${esc(h.meta.unit)}" value="${store.habits[id].log[day] || ''}" placeholder="0"><button data-f="${id}-save">Save</button></form>`;
  return `<div class="logger stepper"><button data-f="${id}-less" data-act="less" aria-label="One fewer: ${name}" ${v ? '' : 'disabled'}>−</button><output>${num(v)}</output><button data-f="${id}-more" data-act="more" aria-label="One more: ${name}">+</button></div>`;
}
// How far along a goal is, its streak, and what keeps the streak going.
function journey(h, p) {
  const s = game.streaks[h.id], limit = h.meta.kind === 'limit', pct = p.target ? Math.min(100, Math.floor(p.actual / p.target * 100)) : 0;
  const bar = limit ? '' : `<div class="pace"><div class="fill" data-bar="${h.id}" style="width:${pct}%"></div>${[25, 50, 75].map(n => `<i class="flag ${pct >= n ? 'won' : ''}" style="left:${n}%"></i>`).join('')}</div>
    <p class="muted"><strong>${num(p.actual)}</strong> of ${esc(amount(h, p.target))} this year (${pct}%)</p>`;
  const books = countsBooks(h.meta) ? shelf(p.target, finishedIn(+day.slice(0, 4)).filter(b => b.finished >= h.meta.start), Object.entries(store.habits[h.id].log).reduce((n, [k, v]) => n + (k.startsWith(day.slice(0, 4)) && k >= h.meta.start && k <= today ? v : 0), 0)) : '';
  let next = '';
  if (s.now && !s.pace && day === today) {
    const when = s.unit === 'day' ? 'today' : `this ${s.unit}`;
    next = limit ? (h.meta.n ? `${num(s.now.done)} of ${num(s.now.need)} used ${when}` : '') : s.now.hit ? `Goal met ${when}` : `${num(s.now.done)} of ${amount(h, s.now.need)} ${when}`;
  }
  const read = someDays(h.meta) ? `${num(valueOn(h, day))} of ${plural(h.meta.n, 'page')} ${day === today ? 'today' : 'that day'}` : '';
  const bits = [read ? `<span>${read}</span>` : '', s.length ? `<span class="flame">🔥 ${streakText(s)}</span>` : '', next ? `<span>${esc(next)}</span>` : '', s.savers ? `<span>${saverText(s)}</span>` : ''].filter(Boolean).join('');
  return `<div class="journey">${bar}${books}${bits ? `<p class="bits muted">${bits}</p>` : ''}</div>`;
}
const pageText = s => s.to ? `pages ${num(s.from)} to ${num(s.to)} (${plural(pagesIn(s), 'page')})${s.fin ? ', finished' : ''}` : 'finished';
const byRecent = list => [...list].sort((a, b) => b.last.localeCompare(a.last));
function readingNow() {
  const open = byRecent(books().filter(b => !b.finished));
  return open.map(b => `<li><div class="grow"><strong>${esc(b.title)}</strong><p class="muted">${b.at ? `On page ${num(b.at)}${b.pages ? ` of ${num(b.pages)}` : ''}` : 'Not started'}</p>${b.pages ? `<div class="pace thin"><div class="fill" data-bar="${b.id}" style="width:${Math.min(100, b.at / b.pages * 100).toFixed(1)}%"></div></div>` : ''}</div><button class="quiet" data-book="${b.id}" aria-label="Edit ${esc(b.title)}">Edit</button></li>`).join('');
}
function readingCard(habits) {
  if (!habits.some(h => isReading(h.meta))) return '';
  const titles = Object.fromEntries(store.books.map(b => [b.id, b.title]));
  const list = store.sessions.filter(s => s.day === day).map(s => `<li><div class="grow"><strong>${esc(titles[s.book])}</strong><p class="muted">${pageText(s)}</p></div><button class="quiet bad" data-session="${s.id}" aria-label="Remove ${esc(titles[s.book])}, ${pageText(s)}">Remove</button></li>`).join('');
  const open = readingNow();
  if (!list && !open) return '';
  return `<h3>Reading</h3><div class="card reading">${list ? `<h2>Read ${day === today ? 'today' : `on ${nice(day, { day: 'numeric', month: 'long' })}`}</h2><ul>${list}</ul>` : ''}${open ? `<h2>Books in progress</h2><ul>${open}</ul>` : ''}</div>`;
}
function renderToday(habits) {
  $('daybar').hidden = !habits.length;
  $('day').value = day; $('day').max = today;
  $('today').hidden = $('dayOn').disabled = day === today;
  if (!habits.length) {
    $('list').innerHTML = '<div class="card empty"><h2>What do you want to do more of, or less of?</h2><p class="muted">Add a habit and a goal. Log it as you go and you\'ll see whether you\'re on pace for the year.</p><button class="primary" data-act="add">Add your first habit</button></div>';
    return;
  }
  const groups = grouped(habits), y = +day.slice(0, 4);
  $('list').innerHTML = groups.map(([c, list]) => (c || groups.length > 1 ? `<h3>${esc(c || 'Other')}</h3>` : '') + list.map(h => {
    const p = progress(h, y, today), soon = p.state === 'inactive', [text, tone] = soon ? LABEL.upcoming : label(h, p);
    return `<article class="card habit" data-id="${h.id}"><h2>${esc(h.meta.name)}</h2>${logger(h)}<p class="muted">${esc(goalText(h.meta))}<br><span class="status ${tone}">${text}</span></p>${soon || p.state === 'upcoming' ? '' : journey(h, p)}</article>`;
  }).join('')).join('') + readingCard(habits);
}

// ---- Progress ----
function bars(h, p) {
  const W = 600, H = 134, base = 108, top = 10, max = Math.max(...p.months.map(m => Math.max(m.actual, m.target)), 1), y = v => base - v / max * (base - top);
  const cols = p.months.map((m, i) => {
    const x = i * 50 + 13, live = m.target > 0 || m.actual > 0, height = base - y(m.actual), r = Math.min(4, height);
    const tip = `${nice(m.key, { month: 'long' })}: ${amount(h, m.actual)}${live ? `, ${h.meta.kind === 'limit' ? 'limit' : 'goal'} ${num(m.target)}` : ''}`;
    return `<g data-tip="${esc(tip)}" tabindex="0" role="img" aria-label="${esc(tip)}"><rect class="zone" x="${i * 50}" y="0" width="50" height="${H}"/>` +
      (height > 0 ? `<path class="bar" d="M${x} ${base}V${base - height + r}q0-${r} ${r}-${r}h${24 - 2 * r}q${r} 0 ${r} ${r}V${base}z"/>` : '') +
      (m.target > 0 ? `<line class="goal" x1="${x - 4}" x2="${x + 28}" y1="${y(m.target)}" y2="${y(m.target)}"/>` : '') +
      `<text x="${x + 12}" y="${base + 19}" text-anchor="middle">${nice(m.key, { month: 'short' }).slice(0, 3)}</text></g>`;
  }).join('');
  return `<p class="chartname">By month <span class="muted">(the line marks each month's ${h.meta.kind === 'limit' ? 'limit' : 'goal'})</span></p>
    <svg class="bars" viewBox="0 0 ${W} ${H}">${cols}<line class="base" x1="0" x2="${W}" y1="${base}" y2="${base}"/></svg><p class="muted readout">Tap a month for its numbers.</p>`;
}
function yearMap(h, p) {
  const first = toMs(`${year}-01-01`), offset = (new Date(first).getUTCDay() + 6) % 7; // Weeks start on Monday.
  const max = Math.max(1e-9, ...Object.entries(h.log).filter(([k]) => k.startsWith(year + '-')).map(e => e[1]));
  let out = '', month = '';
  for (let k = `${year}-01-01`, i = offset; k.startsWith(year + '-'); k = addDays(k, 1), i++) {
    const x = Math.floor(i / 7) * 12, y = 14 + (i % 7) * 12, v = valueOn(h, k), open = k >= h.meta.start && k <= today;
    if (k.slice(5, 7) !== month) { month = k.slice(5, 7); out += `<text x="${x}" y="9">${nice(k, { month: 'short' })}</text>`; }
    out += `<rect x="${x}" y="${y}" width="10" height="10" rx="2" class="${open ? (v ? 'hit' : '') : 'off'}"${open ? ` data-d="${k}"` : ''}${open && v ? ` fill-opacity="${(0.35 + 0.65 * v / max).toFixed(2)}"` : ''}><title>${esc(`${nice(k)}: ${open && v ? (h.meta.kind === 'pages' ? plural(v, 'page') : amount(h, v)) : 'nothing logged'}`)}</title></rect>`;
  }
  return `<p class="chartname">Every day <span class="muted">(tap a day to change it)</span></p><div class="scroll"><svg class="map" viewBox="-1 0 648 99" role="img" aria-label="${esc(`${h.meta.name}, ${amount(h, p.actual)} logged in ${year}`)}">${out}</svg></div>`;
}
function progressCard(h, p) {
  const [text, tone] = label(h, p), running = p.elapsed !== undefined && year === +today.slice(0, 4), limit = h.meta.kind === 'limit';
  const pct = n => (p.target ? Math.min(100, n / p.target * 100) : n ? 100 : 0).toFixed(1);
  const bar = p.target || p.actual ? `<div class="pace"><div class="fill ${tone}" style="width:${pct(p.actual)}%"></div>${running && p.target ? `<div class="mark" style="left:${pct(p.expected)}%"></div>` : ''}</div>` : '';
  const table = p.months.map(m => `<tr><th>${nice(m.key, { month: 'long' })}</th><td>${num(m.actual)}</td><td>${num(m.target)}</td></tr>`).join('');
  return `<article class="card" data-id="${h.id}">
    <div class="row between"><div><h2>${esc(h.meta.name)}</h2><p class="muted">${esc(goalText(h.meta))}</p></div><span class="status ${tone}">${text}</span></div>
    ${bar}<p><strong>${esc(amount(h, p.actual))}</strong> ${limit && !p.target ? 'this year' : `of ${num(p.target)}`}${running && p.target ? ` <span class="muted">(${limit ? 'allowed' : 'needed'} by now: ${num(p.expected)})</span>` : ''}</p>
    <p class="muted">${esc(advice(h, p))}</p>
    ${p.state === 'upcoming' ? '' : bars(h, p) + yearMap(h, p) + `<details data-f="${h.id}-table"><summary>Show as a table</summary><table><thead><tr><th>Month</th><th>Logged</th><th>${limit ? 'Limit' : 'Goal'}</th></tr></thead><tbody>${table}</tbody></table></details>`}
    <div class="row"><button class="quiet" data-act="edit" aria-label="Edit ${esc(h.meta.name)}">Edit</button><button class="quiet bad" data-act="delete" aria-label="Delete ${esc(h.meta.name)}">Delete</button></div>
  </article>`;
}
function bookshelf(habits) {
  const done = finishedIn(year), goal = habits.find(h => countsBooks(h.meta) && progress(h, year, today).state !== 'inactive'), open = year === +today.slice(0, 4) ? readingNow() : '';
  if (!done.length && !open) return '';
  const list = done.map(b => `<li><div class="grow"><strong>${esc(b.title)}</strong><p class="muted">Finished ${nice(b.finished, { day: 'numeric', month: 'long' })}${b.read ? `, ${plural(b.read, 'page')} read` : ''}</p></div><button class="quiet" data-book="${b.id}" aria-label="Edit ${esc(b.title)}">Edit</button></li>`).join('');
  return `<h3>Bookshelf</h3><div class="card reading">${shelf(goal ? goal.meta.n : done.length, done)}${list ? `<h2>${plural(done.length, 'book')} finished</h2><ul>${list}</ul>` : ''}${open ? `<h2>Books in progress</h2><ul>${open}</ul>` : ''}</div>`;
}
function renderProgress(habits) {
  const now = +today.slice(0, 4), years = habits.map(h => +h.meta.start.slice(0, 4));
  $('year').textContent = year;
  $('prev').disabled = year <= Math.min(now, ...years); $('next').disabled = year >= Math.max(now, ...years);
  const shown = new Map(habits.map(h => [h, progress(h, year, today)]).filter(([, p]) => p.state !== 'inactive'));
  const groups = grouped(shown.keys()), started = list => list.filter(h => shown.get(h).state !== 'upcoming');
  const rows = groups.map(([c, list]) => [c || (groups.length > 1 ? 'Other' : 'All habits'), started(list)]).filter(([, l]) => l.length)
    .map(([c, l]) => `<tr><th>${esc(c)}</th><td>${l.filter(h => onTrack(shown.get(h))).length} of ${l.length}</td></tr>`).join('');
  const open = new Set([...document.querySelectorAll('#charts details[open]')].map(d => d.dataset.f));
  const scrolls = Object.fromEntries([...document.querySelectorAll('#charts [data-id] .scroll')].map(s => [s.closest('[data-id]').dataset.id, s.scrollLeft]));
  $('charts').innerHTML = (rows ? `<div class="card"><table class="overview"><thead><tr><th>Category</th><th>${year < now ? 'Goals reached' : 'On track'}</th></tr></thead><tbody>${rows}</tbody></table></div>` : '') +
    (groups.map(([c, list]) => (c || groups.length > 1 ? `<h3>${esc(c || 'Other')}</h3>` : '') + list.map(h => progressCard(h, shown.get(h))).join('')).join('') ||
    `<p class="card">${habits.length ? `No habits in ${year}. Use the arrows to see another year.` : 'Add a habit to see your progress here.'}</p>`) + bookshelf(habits);
  document.querySelectorAll('#charts details').forEach(d => { d.open = open.has(d.dataset.f); });
  if (view === 'progress') document.querySelectorAll('#charts [data-id] .scroll').forEach(s => {
    const id = s.closest('[data-id]').dataset.id;
    s.scrollLeft = id in scrolls ? scrolls[id] : year === now ? s.scrollWidth * daysBetween(`${year}-01-01`, today) / 366 - s.clientWidth / 2 : 0;
  });
}

function render() {
  game = scoreNow();
  const habits = habitsNow(), focus = document.activeElement?.dataset?.f, y = view === 'progress' ? year : +today.slice(0, 4);
  const going = habits.map(h => progress(h, y, today)).filter(p => p.state !== 'inactive' && p.state !== 'upcoming'), ok = going.filter(onTrack).length;
  $('headline').textContent = view === 'settings' ? 'Settings' : view === 'rewards' ? 'Rewards' : !going.length ? 'Habit Tracker' : y < +today.slice(0, 4) ? `${ok} of ${going.length} goals reached` : `${ok} of ${plural(going.length, 'habit')} on track`;
  $('subhead').textContent = nice(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('points').hidden = !habits.length || view === 'settings' || view === 'rewards';
  $('points').textContent = `⭐ ${plural(game.points, 'point')} · ${LEVELS[game.level][1]}`;
  $('add').hidden = view === 'settings' || view === 'rewards';
  $('notice').textContent = store.problem; $('notice').hidden = !store.problem;
  $('remind').hidden = view === 'settings' || !backupDue(habits);
  for (const v of ['today', 'progress', 'rewards', 'settings']) {
    $('view-' + v).hidden = v !== view;
    const tab = document.querySelector(`nav [data-view=${v}]`);
    v === view ? tab.setAttribute('aria-current', 'page') : tab.removeAttribute('aria-current');
  }
  if (view === 'today') renderToday(habits);
  if (view === 'progress') renderProgress(habits);
  if (view === 'rewards') $('view-rewards').innerHTML = rewardsView(game, habits);
  growBars();
  if (focus) document.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
}
// Shows what the latest change earned. Each level, badge and milestone is only celebrated once.
function cheer(before) {
  const keys = [...Array.from({ length: game.level }, (_, i) => `level:${i + 1}`), ...[...game.badges].map(b => `badge:${b}`), ...game.marks.map(m => m.key)];
  const seen = store.game.seen && new Set(store.game.seen), fresh = seen ? keys.filter(k => !seen.has(k)) : [];
  if (!seen || fresh.length) saveSeen([...new Set([...(seen || []), ...keys])]);
  const earned = game.points - (before?.points ?? game.points), lines = [], name = id => store.habits[id].meta.name;
  let title = '';
  const marks = Object.values(Object.fromEntries(game.marks.filter(m => fresh.includes(m.key)).map(m => [m.id, m])));
  for (const m of marks) { const text = m.pct === 100 ? `${name(m.id)}: goal reached!` : `${name(m.id)}: ${m.pct}% of the way there`; title ? lines.push(text) : title = text; }
  if (fresh.some(k => k.startsWith('level:'))) { const text = `Level up: ${LEVELS[game.level][1]}`; title ? lines.push(text) : title = text; }
  for (const [id, icon, text] of BADGES) if (fresh.includes('badge:' + id)) { const t = `New badge: ${icon} ${text}`; title ? lines.push(t) : title = t; }
  const big = !!title;
  if (before && earned > 0) {
    const up = Object.keys(game.streaks).find(id => game.streaks[id].length > (before.streaks[id]?.length || 0));
    const text = `+${plural(earned, 'point')}`;
    title ? lines.push(text) : title = text;
    if (up) lines.push(`${name(up)}: ${streakText(game.streaks[up])}`);
  }
  if (title) celebrate(title, lines.slice(0, 4), big);
}
onChange(source => { const before = game; render(); if (source !== 'tab') cheer(before); });

// ---- Adding and editing ----
const FORM = {
  days: ['Days per week', 'For example, 3 for exercise, or 7 for every day.', 1, 7, 1], times: ['Times per month', 'For example, 2 for calling family twice a month.', 1, 1000, 1],
  pages: ['Pages', 'Log your start and finish page for each book you read.', 1, 100000, 1],
  books: ['Books in the year', 'Each book you finish fills a space on your shelf.', 1, 1000, 1],
  total: ['Total for the year', 'Log an amount whenever you make progress.', 0.01, 1e9, 'any'], limit: ['No more than', 'Only log when it happens. Days with nothing logged count as a success. Use 0 to avoid it completely.', 0, 1000, 1],
};
function showKind() {
  const f = $('form').elements, [text, hint, min, max, step] = FORM[f.kind.value];
  $('nLabel').textContent = text; $('kindHint').textContent = hint;
  Object.assign(f.n, { min, max, step });
  $('unitBox').hidden = f.unit.disabled = f.kind.value !== 'total'; f.unit.required = !f.unit.disabled;
  $('perBox').hidden = !['limit', 'pages'].includes(f.kind.value);
  f.per.options[0].hidden = f.per.options[0].disabled = f.kind.value !== 'pages';
  if (f.kind.value !== 'pages' && f.per.value === 'day') f.per.value = 'week';
  $('daysBox').hidden = f.kind.value !== 'pages' || f.per.value !== 'day';
}
function openForm(h) {
  editing = h || null;
  const f = $('form').elements, m = h?.meta;
  $('form').reset();
  $('dlgTitle').textContent = h ? 'Edit habit' : 'Add a habit';
  $('kindBox').hidden = !!h; // Existing entries only make sense for the original type.
  $('cats').innerHTML = [...new Set([...all().map(x => x.meta.category).filter(Boolean), 'Health', 'Work', 'Family', 'Learning'])].map(c => `<option value="${esc(c)}">`).join('');
  // In December, most people are planning for the new year.
  f.start.value = today.slice(5, 7) === '12' ? `${+today.slice(0, 4) + 1}-01-01` : today;
  if (m) for (const k of ['name', 'category', 'kind', 'n', 'unit', 'start']) f[k].value = m[k];
  f.per.value = m?.per || 'week';
  f.days.value = m?.days || 7;
  if (m && countsBooks(m)) f.kind.value = 'books';
  showKind();
  $('dlg').showModal();
}
$('add').onclick = () => openForm();
$('cancel').onclick = () => $('dlg').close();
$('form').elements.kind.onchange = () => { const f = $('form').elements; showKind(); if (f.kind.value === 'pages') { f.per.value = 'day'; showKind(); } };
$('form').elements.per.onchange = showKind;
$('form').onsubmit = e => {
  const f = e.target.elements;
  for (const box of [f.name, f.unit]) box.value = box.value.trim();
  if (!e.target.checkValidity()) { e.preventDefault(); e.target.reportValidity(); return; }
  const shelfGoal = f.kind.value === 'books', old = editing && store.habits[editing.id].meta;
  const meta = { kind: shelfGoal ? 'total' : f.kind.value, name: f.name.value, category: f.category.value, n: +f.n.value, per: ['limit', 'pages'].includes(f.kind.value) ? f.per.value : '', days: f.kind.value === 'pages' && f.per.value === 'day' ? +f.days.value : 7, unit: shelfGoal ? old?.unit || 'books' : f.unit.value, start: f.start.value, linked: old ? old.linked : true, was: old?.was || [] };
  if (old && ['n', 'per', 'days'].some(k => old[k] !== meta[k])) { // Days before today keep the goal they had.
    const to = addDays(today, -1);
    if (!meta.was.some(w => w.to === to)) meta.was = [...meta.was, { to, n: old.n, per: old.per, days: old.days }];
  }
  if (!editing) year = Math.max(+today.slice(0, 4), +meta.start.slice(0, 4));
  saveMeta(editing?.id || crypto.randomUUID(), meta);
  if (!backupDay()) setBackupDay(today);
  navigator.storage?.persist?.();
};

// ---- Reading ----
const again = () => { const f = $('readForm').elements; return f.book.value === '' ? null : books().find(b => b.id === f.book.value); };
function bookChosen() {
  const f = $('readForm').elements, b = again();
  $('newBook').hidden = !!b; f.title.disabled = f.total.disabled = !!b;
  f.from.value = b ? (b.pages && b.at >= b.pages ? '' : b.at + 1) : 1; f.to.value = ''; f.fin.checked = false;
  pagesTyped();
}
function pagesTyped() {
  const f = $('readForm').elements, b = again(), total = b ? b.pages : +f.total.value || 0, from = +f.from.value, to = +f.to.value;
  f.to.max = f.from.max = total || 100000;
  if (total && to === total) f.fin.checked = true;
  f.to.required = !f.fin.checked; f.from.required = !f.fin.checked || !!f.to.value;
  f.to.setCustomValidity(to && from > to ? 'The finish page must be the same as or after the start page.' : '');
  $('readCount').textContent = to && from && from <= to ? `${plural(to - from + 1, 'page')} read` : total ? `This book has ${num(total)} pages.` : '';
}
function openReading() {
  const open = byRecent(books().filter(b => !b.finished));
  $('readForm').reset();
  $('readDay').textContent = day === today ? 'Today' : nice(day);
  $('readForm').elements.book.innerHTML = open.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('') + '<option value="">Add a new book</option>';
  $('readSaved').textContent = '';
  bookChosen(); $('readDlg').open || $('readDlg').showModal();
}
$('readForm').elements.book.onchange = bookChosen;
$('readForm').oninput = pagesTyped;
$('readCancel').onclick = () => $('readDlg').close();
$('readForm').onsubmit = e => {
  e.preventDefault();
  const f = e.target.elements, b = again();
  f.title.value = f.title.value.trim(); pagesTyped();
  if (!e.target.reportValidity()) return;
  const made = b ? null : { id: crypto.randomUUID(), title: f.title.value, pages: +f.total.value || 0 }, to = +f.to.value || 0;
  const session = { id: crypto.randomUUID(), day, book: (b || made).id, from: to ? +f.from.value : 0, to, fin: f.fin.checked };
  const more = e.submitter?.value === 'more';
  if (!more) $('readDlg').close();
  addSession(session, made);
  if (more) { openReading(); $('readSaved').textContent = `Saved ${(b || made).title}. Choose the next book.`; f.book.value = ''; bookChosen(); f.book.focus(); }
};
let bookEditing;
function openBook(id) {
  const b = bookEditing = books().find(x => x.id === id), f = $('bookForm').elements;
  f.title.value = b.title; f.total.value = b.pages || ''; f.total.min = Math.max(1, b.furthest);
  $('bookDlg').showModal();
}
$('bookCancel').onclick = () => $('bookDlg').close();
$('bookDelete').onclick = () => { if (confirm(`Delete "${bookEditing.title}" and the pages logged for it?`)) { $('bookDlg').close(); removeBook(bookEditing.id); } };
$('bookForm').onsubmit = e => {
  const f = e.target.elements;
  f.title.value = f.title.value.trim();
  if (!e.target.checkValidity()) { e.preventDefault(); e.target.reportValidity(); return; }
  saveBook({ id: bookEditing.id, title: f.title.value, pages: +f.total.value || 0 });
};

function act(e) {
  const hold = e.target.closest('button')?.dataset || {};
  if (hold.book) return openBook(hold.book);
  if (hold.session) { removeSession(hold.session); return; }
  if (hold.act === 'read') return openReading();
  const cell = e.target.closest('[data-d]'), tip = e.target.closest('[data-tip]'), card = e.target.closest('[data-id]');
  if (cell) { day = cell.dataset.d; view = 'today'; render(); document.querySelector(`#list [data-id="${card.dataset.id}"]`)?.scrollIntoView({ block: 'center' }); return; }
  if (tip) { card.querySelector('.readout').textContent = tip.dataset.tip; return; }
  const what = e.target.closest('button')?.dataset.act, h = card && store.habits[card.dataset.id];
  if (what === 'add') openForm();
  if (!h) return;
  const v = valueOn(h, day);
  if (what === 'tick') saveEntry(h.id, day, v ? 0 : 1);
  if (what === 'more') saveEntry(h.id, day, v + 1);
  if (what === 'less') saveEntry(h.id, day, v - 1);
  if (what === 'edit') openForm(h);
  if (what === 'delete' && confirm(`Delete "${h.meta.name}" and everything you've logged for it? Points and badges you've earned are kept.`)) remove(h.id, game.streaks[h.id].points, [...game.badges]);
}
$('list').onclick = $('charts').onclick = act;
const showTip = e => { const t = e.target.closest('[data-tip]'); if (t) t.closest('[data-id]').querySelector('.readout').textContent = t.dataset.tip; };
$('charts').addEventListener('pointerover', showTip); $('charts').addEventListener('focusin', showTip);
$('list').onsubmit = e => { e.preventDefault(); e.target.querySelector('button').focus(); saveEntry(e.target.closest('[data-id]').dataset.id, day, +e.target.querySelector('input').value || 0); };

// ---- Navigation ----
document.querySelector('nav').onclick = e => {
  const next = e.target.closest('[data-view]')?.dataset.view;
  if (!next) return;
  view = next;
  if (view === 'progress') { // Open on the first year that has something to show.
    const first = Math.min(...all().map(h => +h.meta.start.slice(0, 4)));
    if (Number.isFinite(first) && year < first) year = first;
  }
  render(); scrollTo(0, 0);
};
const go = d => { if (validKey(d) && d <= today) day = d; render(); };
$('day').onchange = e => go(e.target.value);
$('dayBack').onclick = () => go(addDays(day, -1)); $('dayOn').onclick = () => go(addDays(day, 1)); $('today').onclick = () => go(today);
$('prev').onclick = () => { year--; render(); }; $('next').onclick = () => { year++; render(); };
function newDay() {
  const now = localKey();
  if (document.hidden || now === today) return;
  if (day === today) day = now;
  if (year === +today.slice(0, 4)) year = +now.slice(0, 4);
  today = now; render();
}
document.addEventListener('visibilitychange', newDay); setInterval(newDay, 60000);

// ---- Settings ----
// Once a month, if anything has been logged.
const backupDue = habits => (store.sessions.length || habits.some(h => Object.keys(h.log).length)) && !!backupDay() && daysBetween(backupDay(), today) >= 30;
const backedUp = () => { setBackupDay(today); render(); };
$('later').onclick = backedUp;
$('export').onclick = $('backupNow').onclick = async () => {
  const name = `habit-tracker-${today}.json`, file = new File([JSON.stringify(snapshot(), null, 2)], name, { type: 'application/json' });
  if (matchMedia('(display-mode: standalone)').matches && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); backedUp(); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  backedUp();
};
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  let data;
  try { data = cleanData(JSON.parse(await file.text())); } catch (err) { alert('That file is not a habit tracker backup, so nothing was changed.'); return; }
  if (confirm(`Replace what's here with the ${plural(Object.keys(data.habits).length, 'habit')} in this backup?`)) { setBackupDay(today); game = null; restore(data); }
};
// On an iPhone, Safari and the installed app keep separate data, so install before adding habits.
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
$('install').hidden = installed || navigator.standalone === undefined;

load(); render(); cheer();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline copy unavailable', e));
  navigator.serviceWorker.ready.then(() => { $('offline').textContent = 'Ready to use offline.'; });
}
