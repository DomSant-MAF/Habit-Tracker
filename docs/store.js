// The habits, kept only on this device.
import { cleanHabit } from './logic.js';
const KEY = 'habits-v2', BACKUP = 'habits-backup-day';
export const store = { habits: {}, problem: '' };
let unreadable = false, changed = () => {};
export const onChange = fn => { changed = fn; };

export function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '{"habits":[]}');
    store.habits = Object.fromEntries(data.habits.map(cleanHabit).map(h => [h.id, h]));
    unreadable = false; store.problem = '';
  } catch (e) {
    unreadable = true; // Leave the stored data alone rather than overwrite it.
    store.problem = 'Your saved habits could not be read, so changes will not be saved. Restore a backup in Settings to continue.';
  }
}
function save() {
  if (!unreadable) try {
    localStorage.setItem(KEY, JSON.stringify({ habits: all() }));
    store.problem = '';
  } catch (e) { store.problem = 'Your changes could not be saved on this device. Save a backup in Settings so you do not lose them.'; }
  changed();
}
export const all = () => Object.values(store.habits);
export function saveMeta(id, meta) {
  store.habits[id] = cleanHabit({ id, meta, log: store.habits[id]?.log || {} });
  save();
}
export function saveEntry(id, day, v) {
  const log = { ...store.habits[id].log };
  if (v > 0) log[day] = v; else delete log[day];
  store.habits[id] = { ...store.habits[id], log };
  save();
}
export function remove(id) { delete store.habits[id]; save(); }
export function restore(habits) {
  store.habits = Object.fromEntries(habits.map(h => [h.id, h]));
  unreadable = false;
  save();
}

// The day the backup reminder last started counting from.
export function backupDay() { try { return localStorage.getItem(BACKUP); } catch (e) { return null; } }
export function setBackupDay(day) { try { localStorage.setItem(BACKUP, day); } catch (e) { /* Only the reminder is affected. */ } }

// Another tab saved something.
addEventListener('storage', e => { if (e.key === KEY) { load(); changed(); } });
