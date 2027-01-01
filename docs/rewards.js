// The Rewards screen, the bookshelf and celebrations.
import { BADGES, GOAL_BONUS, LEVELS } from './game.js';
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const num = n => n.toLocaleString(undefined, { maximumFractionDigits: 1 });
export const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const streakText = s => (s.pace ? `${plural(s.length, 'month')} on pace` : `${num(s.length)}-${s.unit} streak`);
export const saverText = s => plural(s.savers, 'streak saver');

export function rewardsView(g, habits) {
  const [min, name] = LEVELS[g.level], next = LEVELS[g.level + 1];
  const rows = [...habits].sort((a, b) => g.streaks[b.id].length - g.streaks[a.id].length || a.meta.name.localeCompare(b.meta.name)).map(h => {
    const s = g.streaks[h.id];
    return `<li><div><strong>${esc(h.meta.name)}</strong><p class="muted">Best: ${num(s.best)}${s.savers ? `. ${saverText(s)} ready` : ''}${s.spent ? `. ${num(s.spent)} used` : ''}</p></div><span class="${s.length ? 'flame' : 'muted'}">${s.length ? '🔥 ' + streakText(s) : 'No streak yet'}</span></li>`;
  }).join('');
  const badges = BADGES.map(([id, icon, title, how]) => `<li class="${g.badges.has(id) ? '' : 'locked'}"><span class="medal" aria-hidden="true">${icon}</span><strong>${title}</strong><span class="muted">${how}${g.badges.has(id) ? '' : ' <span class="sr">(not earned yet)</span>'}</span></li>`).join('');
  return `<div class="card level"><p class="muted">Level ${g.level + 1}</p><h2>${name}</h2><p class="points"><strong>${num(g.points)}</strong> points</p>
    ${next ? `<div class="pace"><div class="fill" data-bar="level" style="width:${((g.points - min) / (next[0] - min) * 100).toFixed(1)}%"></div></div><p class="muted">${plural(next[0] - g.points, 'point')} to ${next[1]}</p>` : '<p class="muted">You have reached the top level.</p>'}</div>
    <div class="card"><h2>Streaks</h2>${rows ? `<ul class="streaks">${rows}</ul>` : '<p class="muted">Add a habit to start your first streak.</p>'}</div>
    <div class="card"><h2>Badges</h2><p class="muted">${g.badges.size} of ${BADGES.length} earned</p><ul class="badges">${badges}</ul></div>
    <div class="card"><h2>How it works</h2><ul class="plain muted">
      <li>Meet a goal for the week to earn 10 points, for the month to earn 40, or for the day to earn 2. Yearly goals count each month you finish on pace.</li>
      <li>Each one in a row earns 10% more, up to double.</li>
      <li>Reaching a yearly goal earns ${GOAL_BONUS} extra.</li>
      <li>Every 4 in a row earns a streak saver (every 7 for daily goals), and you can hold 2. One is used automatically if you miss, so your streak survives.</li>
      <li>Missing never takes points away.</li></ul></div>`;
}

// One space per book in the goal, filled as books are finished.
export function shelf(target, books, extra = 0) {
  const total = Math.ceil(target), done = books.length + Math.floor(extra);
  if (total > 120) return '';
  const spines = Array.from({ length: Math.max(total, done) }, (_, i) => {
    const title = i < done ? books[i]?.title || 'A book' : '';
    const seed = [...title, i].reduce((n, c) => (n * 31 + String(c).charCodeAt(0)) % 997, 7);
    return i < done ? `<i class="book c${seed % 5}" style="height:${26 + seed % 11}px" title="${esc(title)}"></i>` : '<i class="gap"></i>';
  }).join('');
  return `<div class="shelf" role="img" aria-label="Bookshelf: ${num(done)} of ${num(target)} books">${spines}</div>`;
}

let timer;
export function celebrate(title, lines, big) {
  const box = document.getElementById('cheer');
  box.innerHTML = `<strong>${esc(title)}</strong>${lines.map(l => `<p>${esc(l)}</p>`).join('')}`;
  box.classList.toggle('big', big); box.hidden = false;
  clearTimeout(timer); timer = setTimeout(() => { box.hidden = true; }, big ? 5500 : 3000);
  if (!big || calm()) return;
  document.querySelector('.confetti')?.remove();
  const sky = Object.assign(document.createElement('div'), { className: 'confetti', ariaHidden: 'true' });
  for (let i = 0; i < 44; i++) {
    const bit = document.createElement('i');
    bit.className = 'c' + i % 5;
    bit.style.cssText = `left:${Math.random() * 100}%;animation-delay:${Math.random() * .5}s;animation-duration:${1.6 + Math.random() * 1.2}s;--spin:${Math.random() * 900 - 450}deg;--drift:${Math.random() * 120 - 60}px`;
    sky.append(bit);
  }
  document.body.append(sky); setTimeout(() => sky.remove(), 3600);
}

// Lets each bar grow from where it was before, so progress is visible as you log.
const widths = {};
export function growBars() {
  const bars = [...document.querySelectorAll('[data-bar]')].filter(b => b.offsetParent);
  const ends = bars.map(b => b.style.width), from = bars.map(b => widths[b.dataset.bar]);
  bars.forEach((b, i) => { widths[b.dataset.bar] = ends[i]; if (from[i] && from[i] !== ends[i] && !calm()) b.animate([{ width: from[i] }, { width: ends[i] }], { duration: 700, easing: 'ease-out' }); });
}
