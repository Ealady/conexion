/* Persistencia y reglas de los planes. */
(() => {
'use strict';
const KEY = 'conexion.v1'; // misma clave que la versión anterior: no se pierde nada
const SESSION = 'conexion.session';
const uid = (p) => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function read(store, key) {
  try { return JSON.parse(store.getItem(key)) || {}; } catch { return {}; }
}

const state = Object.assign({
  lang: (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es',
  names: ['', ''], starter: 0, timerOn: false, category: 'mix', pin: null, plan: 'free',
  cats: [], questions: [], favorites: [], notes: [], streak: { count: 0, day: 0 }, prizes: null
}, read(localStorage, KEY));
delete state.packs; // los mazos extra pasaron a los planes
if (!CONFIG.plans[state.plan]) state.plan = 'free';

const session = Object.assign({ score: 0, turn: state.starter, liked: [], night: null, decks: {}, prompted: {} }, read(sessionStorage, SESSION));

let onError = () => {};
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { onError(); return false; }
}
function saveSession() {
  try { sessionStorage.setItem(SESSION, JSON.stringify(session)); } catch { /* sin sesión persistente */ }
}

/* ---------- Plan y límites ---------- */
const plan = () => CONFIG.plans[state.plan];
const canUse = (tier) => plan().rank >= CONFIG.plans[tier].rank;
const canAddQuestion = () => state.questions.length < plan().maxQuestions;
const canAddCategory = () => plan().customCategories;

const normalize = (code) => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
async function sha256(text) {
  if (!window.crypto || !crypto.subtle) return '';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
// Devuelve 'ok', 'already' o 'bad'.
async function activate(code) {
  const clean = normalize(code);
  if (!clean) return 'bad';
  const hash = await sha256(clean);
  for (const [id, p] of Object.entries(CONFIG.plans)) {
    const test = CONFIG.allowTestCodes && (p.testCodes || []).some((c) => normalize(c) === clean);
    if (!test && !(p.codeHashes || []).includes(hash)) continue;
    if (p.rank <= plan().rank) return 'already';
    state.plan = id;
    return save() ? 'ok' : 'bad';
  }
  return 'bad';
}

/* ---------- Contenido propio ---------- */
function upsertQuestion(id, entry) {
  const found = state.questions.find((q) => q.id === id);
  if (found) Object.assign(found, entry);
  else if (canAddQuestion()) state.questions.push({ id: uid('q'), ...entry });
  else return false;
  return save();
}
function addCategory(data) {
  if (!canAddCategory()) return false;
  state.cats.push({ id: uid('c'), ...data });
  return save();
}
function removeQuestion(id) {
  state.questions = state.questions.filter((q) => q.id !== id);
  state.favorites = state.favorites.filter((x) => x !== id);
  save();
}
function removeCategory(id) {
  state.questions.filter((q) => q.cat === id).forEach((q) => removeQuestion(q.id));
  state.cats = state.cats.filter((c) => c.id !== id);
  save();
}
function setNote(entry) {
  const note = state.notes.find((n) => n.cardId === entry.cardId);
  if (note) Object.assign(note, entry); else state.notes.push({ id: uid('n'), ...entry });
  return save();
}

/* ---------- Respaldo ---------- */
const exportData = () => ({
  app: 'conexion', version: 1,
  categories: state.cats, questions: state.questions, notes: state.notes, favorites: state.favorites, prizes: state.prizes
});

// Combina por ID, valida cada campo y respeta los límites del plan. Devuelve cuántos se omitieron.
function importData(data) {
  if (!data || data.app !== 'conexion') throw new Error('formato');
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
  let skipped = 0;
  const merge = (old, incoming, allowNew) => {
    const map = new Map(old.map((x) => [x.id, x]));
    incoming.forEach((x) => {
      if (map.has(x.id) || allowNew(map.size)) map.set(x.id, x); else skipped++;
    });
    return [...map.values()];
  };

  state.cats = merge(state.cats, list(data.categories).map((c) => ({
    id: str(c.id, 40), name: str(c.name, 30), emoji: str(c.emoji, 8) || '💛',
    color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#e07a8a'
  })).filter((c) => c.id.startsWith('c-') && c.name), canAddCategory);

  const known = new Set(DATA.CATEGORIES.concat(state.cats).map((c) => c.id));
  state.questions = merge(state.questions, list(data.questions).map((q) => ({
    id: str(q.id, 40), cat: str(q.cat, 40), text: str(q.text, 400), back: str(q.back, 400)
  })).filter((q) => q.id.startsWith('q-') && q.text && known.has(q.cat)), (n) => n < plan().maxQuestions);

  state.notes = merge(state.notes, list(data.notes).map((n) => ({
    id: str(n.id, 40), cardId: str(n.cardId, 40), cardText: str(n.cardText, 400), cat: str(n.cat, 40),
    text: str(n.text, 2000), player: str(n.player, 30), date: Number(n.date) || Date.now()
  })).filter((n) => n.id && n.text), () => true);

  const favs = Array.isArray(data.favorites) ? data.favorites.filter((x) => typeof x === 'string') : [];
  state.favorites = [...new Set(state.favorites.concat(favs))];
  if (Array.isArray(data.prizes)) {
    const prizes = data.prizes.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.slice(0, 60)).slice(0, 10);
    if (prizes.length >= 2) state.prizes = prizes;
  }
  save();
  return skipped;
}

/* ---------- PIN, racha y borrado ---------- */
function hashPin(pin) { // FNV-1a: evita guardar el PIN en claro; no es cifrado
  let h = 2166136261;
  for (const c of 'conexion:' + pin) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16);
}
const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
const streak = () => (today() - state.streak.day <= 1 ? state.streak.count : 0);
function markPlayed() {
  const day = today();
  if (day <= state.streak.day) return false;
  state.streak = { count: day - state.streak.day === 1 ? state.streak.count + 1 : 1, day };
  return save();
}
function wipe() { // conserva el plan comprado
  localStorage.setItem(KEY, JSON.stringify({ plan: state.plan, lang: state.lang }));
  sessionStorage.removeItem(SESSION);
  // Bucket List y cápsulas (js/extras.js): también son privadas.
  localStorage.removeItem('conexion.bucket');
  localStorage.removeItem('conexion.capsules');
}

window.Store = {
  state, session, save, saveSession, plan, canUse, canAddQuestion, canAddCategory, activate,
  upsertQuestion, addCategory, removeQuestion, removeCategory, setNote, exportData, importData,
  hashPin, streak, markPlayed, wipe, setErrorHandler: (fn) => { onError = fn; }
};
})();
