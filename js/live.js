/* Modo en Vivo: salas, sincronización, presencia y limpieza con Firebase Realtime Database.
   El pintado está en ui.js (UI.live). */
(() => {
'use strict';
const { state, session } = Store;
const { $, t } = UI;
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin 0/O/1/I
const ROUNDS = 10;

const configured = () => {
  const c = window.FIREBASE_CONFIG;
  return !!c && ['apiKey', 'databaseURL', 'projectId'].every((k) => typeof c[k] === 'string' && c[k] && !c[k].includes('TU_'));
};

let fb = null;      // funciones del SDK y base de datos, cargadas solo al usar el modo
let unsub = [];     // suscripciones de la sala actual
let wanted = 0;     // invalida respuestas de salas ya abandonadas
const live = {
  code: null, slot: null, room: null, busy: false, error: '', invite: '', showSetup: false,
  pick: { key: '', me: null, them: null, sending: false }, reveals: {}, lastHearts: null
};

/* ---------- Conexión ---------- */
const withTimeout = (promise) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]);
async function connect() {
  if (fb) return fb;
  const [app, auth, db] = await withTimeout(Promise.all(['app', 'auth', 'database'].map((m) => import(`${SDK}firebase-${m}.js`))));
  const instance = app.getApps().length ? app.getApp() : app.initializeApp(FIREBASE_CONFIG);
  const session_ = auth.getAuth(instance), database = db.getDatabase(instance);
  const emu = FIREBASE_CONFIG.emulators; // solo para pruebas locales
  if (emu) {
    auth.connectAuthEmulator(session_, `http://${emu.host}:${emu.auth}`, { disableWarnings: true });
    db.connectDatabaseEmulator(database, emu.host, emu.database);
  }
  await withTimeout(session_.authStateReady());
  const user = session_.currentUser || (await withTimeout(auth.signInAnonymously(session_))).user;
  fb = { ...db, database, uid: user.uid };
  return fb;
}
const at = (path) => fb.ref(fb.database, path);
const roomPath = (sub = '') => `rooms/${live.code}${sub}`;

function explain(e) {
  const code = String((e && (e.code || e.message)) || '').toLowerCase();
  if (code.includes('operation-not-allowed') || code.includes('admin-restricted')) return t('errAuth');
  if (code.includes('permission')) return t('errRules');
  return t('errNetwork');
}

/* ---------- Pintado ---------- */
const myName = () => state.liveName || state.names[0] || '';
const nameOf = (slot) => {
  const p = live.room && live.room.players && live.room.players[slot];
  return (p && p.name) || `${t('player')} ${slot === 'p0' ? 1 : 2}`;
};
function render() {
  UI.live({ ...live, configured: configured(), myName: myName(), nameOf, rounds: ROUNDS });
}

/* ---------- Salas ---------- */
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => ABC[n % ABC.length]).join('');

async function run(task) {
  if (live.busy) return;
  live.busy = true;
  live.error = '';
  render();
  try { await connect(); await task(); } catch (e) { live.error = explain(e); }
  live.busy = false;
  render();
}

const create = () => run(async () => {
  await cleanOldRoom();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    try {
      await withTimeout(fb.set(at(`rooms/${code}`), {
        created: fb.serverTimestamp(), mode: 'lobby',
        players: { p0: { uid: fb.uid, name: myName(), online: true } }
      }));
    } catch (e) {
      if (attempt < 4 && /permission/i.test(e.code || e.message)) continue; // código ocupado
      throw e;
    }
    state.hosted = code;
    Store.save();
    listen(code, 'p0');
    return;
  }
});

const join = (raw) => run(async () => {
  const code = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
  live.invite = code; // se conserva en el campo si algo falla
  if (code.length < 4 || code.length > 6) { live.error = t('errCode'); return; }
  let snap;
  try { snap = await withTimeout(fb.get(at(`rooms/${code}`))); }
  catch (e) { if (/permission/i.test(e.code || e.message)) { live.error = t('errFull'); return; } throw e; }
  const room = snap.val();
  if (!room || !room.players || !room.players.p0) { live.error = t('errNoRoom'); forget(); return; }
  let slot = room.players.p0.uid === fb.uid ? 'p0' : room.players.p1 && room.players.p1.uid === fb.uid ? 'p1' : null;
  if (!slot) {
    if (room.players.p1) { live.error = t('errFull'); return; }
    slot = 'p1';
    try { await withTimeout(fb.set(at(`rooms/${code}/players/p1`), { uid: fb.uid, name: myName(), online: true })); }
    catch (e) { if (/permission/i.test(e.code || e.message)) { live.error = t('errFull'); return; } throw e; }
  }
  listen(code, slot);
});

function listen(code, slot) {
  stop();
  const ticket = wanted;
  Object.assign(live, { code, slot, room: null, reveals: {}, lastHearts: null, invite: '' });
  session.liveRoom = code;
  Store.saveSession();
  const presence = at(`rooms/${code}/players/${slot}/online`);
  unsub.push(fb.onValue(at('.info/connected'), (s) => {
    if (s.val() !== true || ticket !== wanted) return;
    fb.onDisconnect(presence).set(false).then(() => fb.set(presence, true)).catch(() => {});
  }));
  unsub.push(fb.onValue(at(`rooms/${code}`), (s) => {
    if (ticket !== wanted) return;
    const room = s.val();
    // La sala desapareció (el anfitrión la cerró).
    if (!room || !room.players || !room.players[slot]) return closed();
    live.room = room;
    const hearts = (room.cards && room.cards.hearts) || 0;
    if (room.mode === 'cards' && live.lastHearts !== null && hearts > live.lastHearts) remoteLike(room.cards);
    live.lastHearts = hearts;
    fetchReveals(ticket);
    render();
  }, () => { if (ticket === wanted) closed(); }));
}

function stop() {
  wanted++;
  unsub.forEach((off) => off());
  unsub = [];
}
function forget() {
  delete session.liveRoom;
  Store.saveSession();
}
function reset(message = '') {
  stop();
  forget();
  Object.assign(live, { code: null, slot: null, room: null, reveals: {}, error: message });
  render();
}
const closed = () => reset(t('roomClosed'));

async function deleteRoom(code) {
  await fb.remove(at(`answers/${code}`)); // primero: las reglas necesitan que la sala exista
  await fb.remove(at(`rooms/${code}`));
}
// Borra la sala anterior que creó este celular, para no acumular basura.
async function cleanOldRoom() {
  if (!state.hosted) return;
  try { await withTimeout(deleteRoom(state.hosted)); } catch { /* ya no existe o es de otra sesión */ }
  delete state.hosted;
  Store.save();
}
async function leave() {
  if (!live.code) return;
  if (!confirm(t(live.slot === 'p0' ? 'confirmClose' : 'confirmLeave'))) return;
  const { code, slot } = live;
  stop(); // antes de borrar, para no tratarlo como un cierre ajeno
  try {
    await fb.onDisconnect(at(`rooms/${code}/players/${slot}/online`)).cancel();
    if (slot === 'p0') { await deleteRoom(code); delete state.hosted; Store.save(); }
    else {
      await fb.set(at(`rooms/${code}/mode`), 'lobby');
      await fb.remove(at(`rooms/${code}/guess`));
      await fb.remove(at(`rooms/${code}/players/p1`));
    }
  } catch { /* sin conexión: la sala queda y se limpia al crear otra */ }
  reset();
}

function rename(name) {
  state.liveName = name.trim().slice(0, 20);
  Store.save();
  if (live.code) fb.set(at(roomPath(`/players/${live.slot}/name`)), state.liveName).catch(fail);
}
const fail = (e) => UI.toast(explain(e));

/* ---------- Tarjetas sincronizadas ---------- */
// Carta nueva tomada del mazo de ESTE celular; si es propia, viaja su texto para que el otro la vea.
function pickCard(category, used) {
  const own = UI.cards().filter((c) => !c.night && (category === 'mix' || c.cat === category));
  if (!own.length) return null;
  let free = own.filter((c) => !used[c.id]);
  const restart = !free.length;
  if (restart) free = own;
  const card = free[Math.floor(Math.random() * free.length)];
  const custom = state.questions.some((q) => q.id === card.id);
  const cat = state.cats.find((c) => c.id === card.cat);
  return {
    restart, cardId: card.id,
    own: custom || cat ? { text: card.text, back: card.back || '', cat: card.cat, ...(cat ? { emoji: cat.emoji, name: cat.name, color: cat.color } : {}) } : null
  };
}
function deal(category, done) {
  const seq = (live.room.cards && live.room.cards.seq) || 0;
  const used = (live.room.cards && live.room.cards.used) || {};
  const next = pickCard(category, used);
  if (!next) return UI.toast(t('empty'));
  // La transacción evita que dos toques simultáneos salten dos cartas.
  fb.runTransaction(at(roomPath('/cards')), (cur) => {
    if (cur && (cur.seq || 0) !== seq) return;
    const now = cur || { turn: 'p0', score: 0, hearts: 0 };
    return {
      ...now, seq: seq + 1, category, cardId: next.cardId, own: next.own, flipped: false, liked: false,
      used: { ...(next.restart ? {} : now.used), [next.cardId]: true },
      turn: done ? (now.turn === 'p0' ? 'p1' : 'p0') : (now.turn || 'p0'),
      score: (now.score || 0) + (done ? 2 : 0)
    };
  }).catch(fail);
}
const setCards = (changes) => fb.update(at(roomPath('/cards')), changes).catch(fail);
function keepFavorite(id) {
  if (!DATA.CARDS.some((c) => c.id === id) || state.favorites.includes(id)) return;
  state.favorites.push(id);
  Store.save();
}
function like() {
  const cards = live.room.cards;
  if (!cards || cards.liked) return;
  keepFavorite(cards.cardId);
  setCards({ liked: true, hearts: (cards.hearts || 0) + 1 });
}
function remoteLike(cards) {
  keepFavorite(cards.cardId);
  const el = $('liveFav');
  if (el && el.offsetParent) UI.hearts(el, 14);
}

/* ---------- Modo Adivinar ---------- */
function newGame() {
  const previous = (live.room.guess && live.room.guess.game) || 0;
  const order = DATA.GUESS.map((_, i) => i).sort(() => Math.random() - .5).slice(0, ROUNDS);
  fb.runTransaction(at(roomPath('/guess')), (cur) => {
    if (cur && (cur.game || 0) !== previous) return;
    return { game: Date.now(), round: 0, order };
  }).catch(fail);
}
function setMode(mode) {
  if (mode === 'cards' && !(live.room.cards && live.room.cards.cardId)) deal('mix', false);
  if (mode === 'guess' && !live.room.guess) newGame();
  fb.set(at(roomPath('/mode')), mode).catch(fail);
}
const flags = (round) => {
  const g = live.room.guess, done = live.room.done;
  return (done && done[`g${g.game}`] && done[`g${g.game}`][`r${round}`]) || {};
};
// Las respuestas solo se pueden leer cuando las dos están enviadas (lo exigen las reglas).
function fetchReveals(ticket) {
  const g = live.room.guess;
  if (!g) return;
  for (let r = 0; r <= Math.min(g.round, ROUNDS - 1); r++) {
    const key = `${g.game}-${r}`, f = flags(r);
    if (!f.p0 || !f.p1 || key in live.reveals) continue;
    live.reveals[key] = null; // en camino
    fb.get(at(`answers/${live.code}/g${g.game}/r${r}`)).then((s) => {
      if (ticket !== wanted) return;
      live.reveals[key] = s.val();
      render();
    }).catch((e) => { delete live.reveals[key]; fail(e); });
  }
}
function choose(step, index) {
  const g = live.room.guess, key = `${g.game}-${g.round}`;
  if (live.pick.key !== key) live.pick = { key, me: null, them: null, sending: false };
  live.pick[step] = index;
  render();
  if (step === 'them') send();
}
async function send() {
  const g = live.room.guess, pick = live.pick, base = `g${g.game}/r${g.round}/${live.slot}`;
  if (pick.sending || pick.me === null || pick.them === null) return;
  pick.sending = true;
  render();
  try {
    // Primero la respuesta y luego la marca: cuando hay dos marcas, hay dos respuestas.
    try { await fb.set(at(`answers/${live.code}/${base}`), { me: pick.me, them: pick.them }); }
    catch (e) { if (!/permission/i.test(e.code || e.message)) throw e; } // ya estaba enviada
    await fb.set(at(roomPath(`/done/${base}`)), true);
  } catch (e) { pick.sending = false; pick.them = null; fail(e); render(); } // se puede reintentar
}
function nextRound() {
  const { game, round } = live.room.guess;
  fb.runTransaction(at(roomPath('/guess')), (cur) => {
    if (cur && (cur.game !== game || cur.round !== round)) return;
    return cur && { ...cur, round: round + 1 };
  }).catch(fail);
}
// Marcador calculado a partir de las respuestas reveladas (no se guarda: no puede contarse doble).
function tally() {
  const g = live.room.guess, out = { p0: 0, p1: 0, same: 0, played: 0 };
  for (let r = 0; r < ROUNDS; r++) {
    const a = live.reveals[`${g.game}-${r}`];
    if (!a) continue;
    out.played++;
    if (a.p0.them === a.p1.me) out.p0++;
    if (a.p1.them === a.p0.me) out.p1++;
    if (a.p0.me === a.p1.me) out.same++;
  }
  return out;
}

/* ---------- Invitación ---------- */
const link = () => `${location.origin}${location.pathname}?sala=${live.code}`;
async function copyLink() {
  try { await navigator.clipboard.writeText(link()); UI.toast(t('copied')); }
  catch { prompt(t('copyLink'), link()); }
}
const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${t('inviteText')} ${link()}`)}`, '_blank', 'noopener');

/* ---------- Entrada ---------- */
// Al abrir la pantalla: retoma la sala o entra por la invitación.
function open(invite) {
  if (invite) live.invite = invite.toUpperCase().slice(0, 6);
  render();
  if (!configured()) return;
  const code = invite ? live.invite : session.liveRoom;
  if (code && code !== live.code) join(code);
}

window.Live = {
  open, render, tally, flags, configured,
  get code() { return live.code; },
  actions: {
    liveSetup() { live.showSetup = !live.showSetup; render(); },
    liveCreate: create,
    liveLeave: leave,
    liveCopy: copyLink,
    liveWhatsapp: whatsapp,
    liveMode: setMode,
    liveCategory: (id) => deal(id, false),
    liveFlip() { if (live.room.cards) setCards({ flipped: !live.room.cards.flipped }); },
    liveLike: like,
    liveNext: () => deal(live.room.cards.category, true),
    liveSkip: () => deal(live.room.cards.category, false),
    livePickMe: (i) => choose('me', Number(i)),
    livePickThem: (i) => choose('them', Number(i)),
    livePickBack() { live.pick.me = null; render(); },
    liveNextRound: nextRound,
    liveRematch: newGame,
    liveShare() {
      const s = tally(), pct = Math.round(s.same / ROUNDS * 100);
      UI.shareImage({ kicker: t('guessTitle'), main: `${pct}%`, sub: `${t('match')} · ${nameOf('p0')} ${s.p0} – ${s.p1} ${nameOf('p1')}` });
    }
  },
  forms: {
    liveJoin(data) { rename(data.get('name')); join(data.get('code')); },
    liveName(data) { rename(data.get('name')); UI.toast(t('saved')); }
  },
  saveName: rename
};
})();
