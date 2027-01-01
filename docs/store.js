// Everything the app remembers, kept only on this device.
import { cleanGame, cleanReading } from './game.js';
import { cleanHabit } from './logic.js';
const KEY = 'habits-v2', BACKUP = 'habits-backup-day';
export const store = { habits: {}, books: [], sessions: [], game: cleanGame(), problem: '' };
let unreadable = false, changed = () => {};
export const onChange = fn => { changed = fn; };

// Returns a safe copy of saved data or a backup, including ones from before reading and points. Throws if unusable.
export const cleanData = data => ({ habits: Object.fromEntries(data.habits.map(cleanHabit).map(h => [h.id, h])), ...cleanReading(data), game: cleanGame(data.game) });
export const snapshot = () => ({ habits: all(), books: store.books, sessions: store.sessions, game: store.game });

export function load() {
  try {
    Object.assign(store, cleanData(JSON.parse(localStorage.getItem(KEY) || '{"habits":[]}')));
    unreadable = false; store.problem = '';
  } catch (e) {
    unreadable = true; // Leave the stored data alone rather than overwrite it.
    store.problem = 'Your saved habits could not be read, so changes will not be saved. Restore a backup in Settings to continue.';
  }
}
function write() {
  if (!unreadable) try {
    localStorage.setItem(KEY, JSON.stringify(snapshot()));
    store.problem = '';
  } catch (e) { store.problem = 'Your changes could not be saved on this device. Save a backup in Settings so you do not lose them.'; }
}
const save = () => { write(); changed(); };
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
// Points and badges already earned are kept when a habit is deleted.
export function remove(id, points, badges) {
  delete store.habits[id];
  store.game = { ...store.game, points: store.game.points + points, badges };
  save();
}
export function saveBook(book) {
  store.books = store.books.some(b => b.id === book.id) ? store.books.map(b => (b.id === book.id ? book : b)) : [...store.books, book];
  save();
}
export function removeBook(id) {
  store.books = store.books.filter(b => b.id !== id);
  store.sessions = store.sessions.filter(s => s.book !== id);
  save();
}
export function addSession(session, newBook) {
  if (newBook) store.books = [...store.books, newBook];
  store.sessions = [...store.sessions, session];
  save();
}
export function removeSession(id) {
  const { book } = store.sessions.find(s => s.id === id);
  store.sessions = store.sessions.filter(s => s.id !== id);
  // A book with nothing logged was only there because of this entry.
  if (!store.sessions.some(s => s.book === book)) store.books = store.books.filter(b => b.id !== book);
  save();
}
export function saveSeen(seen) { store.game = { ...store.game, seen }; write(); }
export function restore(data) { Object.assign(store, data); unreadable = false; save(); }

// The day the backup reminder last started counting from.
export function backupDay() { try { return localStorage.getItem(BACKUP); } catch (e) { return null; } }
export function setBackupDay(day) { try { localStorage.setItem(BACKUP, day); } catch (e) { /* Only the reminder is affected. */ } }

// Another tab saved something.
addEventListener('storage', e => { if (e.key === KEY) { load(); changed('tab'); } });
