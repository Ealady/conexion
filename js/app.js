/* Inicialización, eventos y lógica de juego. */
(() => {
'use strict';
const { state, session } = Store;
const { $, t } = UI;

let current = null; // id de la tarjeta visible
let view = 'play';
let playing = false; // false: cuadrícula de categorías
const createState = { tab: 'favorites', editing: null, filter: 'all' };
const wheel = { mode: 'who', angle: 0, spinning: false };

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* ---------- Mazo ---------- */
// Devuelve true si se acaba de agotar el mazo de la categoría.
function draw() {
  const ids = UI.pool().map((c) => c.id);
  const key = state.category;
  const saved = session.decks[key];
  let deck = (saved || []).filter((id) => ids.includes(id));
  const exhausted = !!saved && !deck.length;
  if (!deck.length) {
    deck = shuffle(ids.slice());
    if (deck.length > 1 && deck[deck.length - 1] === current) deck.unshift(deck.pop());
  }
  current = deck.pop() || null;
  session.decks[key] = deck;
  Store.saveSession();
  return exhausted;
}

function renderCard() {
  const n = session.night;
  if (n) {
    n.ids = n.ids.filter((id, k) => k < n.i || UI.findCard(id)); // por si borraron una pregunta
    current = n.ids[n.i] || null;
  } else {
    const c = current && UI.findCard(current);
    if (!c || (state.category !== 'mix' && c.cat !== state.category)) draw();
  }
  UI.card(current && UI.findCard(current));
}

function showCard(id) {
  current = id;
  $('card').classList.remove('flipped', 'enter');
  void $('card').offsetWidth; // reinicia la animación
  $('card').classList.add('enter');
  resetTimer();
  renderCard();
}

function nextCard() {
  const exhausted = draw();
  showCard(current);
  const locked = DATA.CARDS.some((c) => !c.night && !Store.canUse(c.tier) && (state.category === 'mix' || c.cat === state.category));
  if (exhausted && state.plan === 'free' && locked && !session.prompted[state.category]) {
    session.prompted[state.category] = true;
    Store.saveSession();
    UI.paywall('deck');
  }
}

/* ---------- Categorías ---------- */
function setPlaying(value) {
  playing = value;
  $('home').hidden = value;
  $('game').hidden = !value;
}
function goHome() {
  setPlaying(false);
  resetTimer();
  UI.home();
  window.scrollTo({ top: 0 });
}
function openCategory(id) {
  state.category = id;
  Store.save();
  current = null;
  setPlaying(true);
  renderPlay();
  nextCard();
  window.scrollTo({ top: 0 });
}

/* ---------- Turnos ---------- */
function markPlayed() { if (Store.markPlayed()) UI.status(); }
function flip() {
  if (!current) return;
  $('card').classList.toggle('flipped');
  markPlayed();
}
function advance(done) {
  if (done) {
    UI.hearts($('nextBtn'), 10);
    session.score += 2;
    session.turn = 1 - session.turn;
    markPlayed();
  }
  const n = session.night;
  if (!n) {
    Store.saveSession();
    UI.status();
    return nextCard();
  }
  if (done) n.done++;
  n.i++;
  Store.saveSession();
  UI.status();
  UI.night();
  if (n.i < n.ids.length) showCard(n.ids[n.i]);
  else { resetTimer(); window.scrollTo({ top: 0 }); UI.hearts($('summary'), 30); }
}

/* ---------- Noche de Cita ---------- */
function startNight() {
  const all = UI.cards();
  const pick = (cat, count, exclusive) => shuffle(all.filter((c) => c.cat === cat && c.night === exclusive).map((c) => c.id)).slice(0, count);
  // 5 por etapa: hasta 2 exclusivas de la noche y el resto del banco.
  const stage = (cats) => {
    const special = cats.flatMap(([cat]) => pick(cat, 2, true));
    let left = special.length;
    // El cupo de las exclusivas se descuenta desde la categoría más intensa.
    const bank = cats.slice().reverse().map(([cat, count]) => {
      const used = Math.min(count, left);
      left -= used;
      return pick(cat, count - used, false);
    }).reverse().flat();
    return bank.concat(special);
  };
  const ids = [...stage([['ice', 5]]), ...stage([['deep', 5]]), ...stage([['dare', 2], ['spicy', 3]])].slice(0, Store.plan().nightCards);
  session.night = { ids, i: 0, done: 0, base: session.score };
  Store.saveSession();
  setPlaying(true);
  show('play');
  UI.status();
  UI.night();
  showCard(ids[0]);
}
function endNight() {
  session.night = null;
  Store.saveSession();
  current = null;
  UI.night();
}

/* ---------- Temporizador ---------- */
const timer = { left: 60, end: 0, id: null };
let audio;
function chime() {
  if (!audio) return;
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * .18;
    o.frequency.value = f;
    g.gain.setValueAtTime(.0001, at);
    g.gain.exponentialRampToValueAtTime(.15, at + .03);
    g.gain.exponentialRampToValueAtTime(.0001, at + .9);
    o.connect(g).connect(audio.destination);
    o.start(at);
    o.stop(at + 1);
  });
}
const renderTimer = () => UI.timer(timer.left, !!timer.id);
function stopTimer() { clearInterval(timer.id); timer.id = null; renderTimer(); }
function resetTimer() { timer.left = 60; stopTimer(); }
function tick() {
  timer.left = Math.max(0, (timer.end - Date.now()) / 1000);
  if (timer.left > 0) return renderTimer();
  stopTimer();
  chime();
  if (navigator.vibrate) navigator.vibrate(200);
}
function toggleTimer() {
  if (timer.id) return stopTimer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (Ctx) { audio = audio || new Ctx(); audio.resume(); }
  if (timer.left === 0) timer.left = 60;
  timer.end = Date.now() + timer.left * 1000;
  timer.id = setInterval(tick, 250);
  renderTimer();
}

/* ---------- Vistas ---------- */
function renderView() {
  if (view === 'modes') UI.modes();
  if (view === 'create') UI.create(createState);
  if (view === 'plans') UI.plans();
  if (view === 'live') Live.render();
  Extras.render(view);
}
function show(next) {
  view = next;
  createState.editing = null;
  if (next !== 'play') stopTimer();
  document.querySelectorAll('.view').forEach((el) => { el.hidden = el.id !== 'view-' + next; });
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const tab = ['live', 'bucket', 'capsule'].includes(next) ? 'modes' : next; // estas vistas cuelgan de Modos
    b.classList.toggle('on', b.dataset.tab === tab);
    b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
  });
  renderView();
  window.scrollTo({ top: 0 });
}
function renderPlay() {
  if (state.category !== 'mix' && !DATA.CATEGORIES.concat(state.cats).some((c) => c.id === state.category)) state.category = 'mix';
  UI.status();
  UI.home();
  if (playing) renderCard(); // en la cuadrícula no se reparte carta
  UI.night();
  renderTimer();
}
function renderAll() {
  document.documentElement.lang = state.lang;
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('[data-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.label)); el.title = t(el.dataset.label); });
  $('langBtn').textContent = state.lang === 'es' ? 'EN' : 'ES';
  $('langBtn').setAttribute('aria-label', state.lang === 'es' ? 'Switch to English' : 'Cambiar a español');
  renderPlay();
  renderView();
}
function setLang(lang) {
  state.lang = lang;
  Store.save();
  renderAll();
}
function openLive(invite) {
  show('live');
  Live.open(invite);
}

// Tras cambiar datos: repinta sin perder el desplazamiento.
function refresh() {
  const y = window.scrollY;
  renderPlay();
  renderView();
  window.scrollTo(0, y);
}

/* ---------- Ruleta ---------- */
const openWheel = () => UI.roulette(wheel.mode, wheel.angle);
function spin() {
  if (wheel.spinning) return;
  const c = $('wheel'), mode = wheel.mode, items = UI.wheelItems(mode), i = Math.floor(Math.random() * items.length);
  const target = 360 - (i + .5) * 360 / items.length;
  wheel.angle += 1800 + ((target - wheel.angle % 360) + 360) % 360;
  wheel.spinning = true;
  $('wheelResult').textContent = '';
  c.style.transform = `rotate(${wheel.angle}deg)`;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    wheel.spinning = false;
    if (!c.isConnected || !$('modal').open) return; // cerraron antes de terminar
    if (mode === 'who') {
      session.turn = i % 2;
      Store.saveSession();
      UI.status();
      $('wheelResult').textContent = `${t('nextIs')} ${items[i]}`;
    } else $('wheelResult').textContent = items[i];
    UI.hearts($('wheelResult'), 12);
  }, still ? 0 : 3600);
}

/* ---------- Transición tras registrar los nombres ---------- */
function showIntro() {
  const el = $('intro'), messages = t('introSteps');
  const say = (i) => {
    const p = $('introMsg');
    p.textContent = messages[i];
    p.style.animation = 'none';
    void p.offsetWidth; // reinicia la animación
    p.style.animation = '';
  };
  $('introTitle').textContent = t('introTitle').replace(/\{([12])\}/g, (m, n) => state.names[n - 1]);
  say(0);
  el.hidden = false;
  $('app').inert = true;
  void el.offsetWidth; // para que se vea el fundido de entrada
  el.classList.add('show');
  setTimeout(() => say(1), 700);
  setTimeout(() => say(2), 1400);
  setTimeout(() => { // ya opaca: se cambia de pantalla por debajo
    if (view !== 'plans') return; // p. ej. entretanto llegó una cápsula por enlace
    if (!session.night) goHome();
    show('play');
  }, 400);
  setTimeout(() => el.classList.remove('show'), 2000);
  setTimeout(() => {
    el.hidden = true;
    $('app').inert = !$('lock').hidden;
  }, 2350);
}

/* ---------- PIN ---------- */
function lock() {
  if (!state.pin) return;
  stopTimer();
  UI.closeModal();
  $('lock').hidden = false;
  $('app').inert = true;
  $('pinInput').value = '';
  $('pinErr').textContent = '';
  $('pinInput').focus();
}

/* ---------- Cápsula recibida por enlace ---------- */
let notice = ''; // con PIN, el aviso espera al desbloqueo
function receiveCapsule() {
  const result = Extras.receive();
  if (!result) return;
  if (result.ok) { UI.closeModal(); show('capsule'); }
  if (!result.message) return;
  if ($('lock').hidden) UI.toast(result.message);
  else notice = result.message;
}

/* ---------- Acciones ---------- */
const actions = {
  openCategory,
  goHome,
  closeModal: UI.closeModal,
  noLink: () => UI.toast(t('noLink')),
  paywall: (reason) => UI.paywall(reason),
  haveCode() { UI.closeModal(); show('plans'); $('code').focus(); $('code').scrollIntoView({ block: 'center' }); },
  newCategory() {
    if (!Store.canAddCategory()) return UI.paywall('category');
    createState.tab = 'questions';
    show('create');
    $('catSection').scrollIntoView({ block: 'start' });
  },
  nightStart: startNight,
  nightAgain: startNight,
  nightExit() { endNight(); goHome(); show('modes'); },
  nightShare() {
    const n = session.night;
    UI.shareImage({ kicker: `🌙 ${t('shareText')}`, main: String(session.score - n.base), sub: `${t('points')} · ${t('doneCount')}: ${n.done}/${n.ids.length}` });
  },
  roulette: openWheel,
  wheelMode(id) { if (!wheel.spinning) { wheel.mode = id; openWheel(); } },
  spin,
  restorePrizes() { if (!wheel.spinning) { state.prizes = null; Store.save(); openWheel(); } },
  live: () => openLive(),
  liveExit: () => show('modes'),
  bucket: () => show('bucket'),
  capsule: () => show('capsule'),
  extrasBack: () => show('modes'),
  legal: UI.legal,
  createTab(id) { createState.tab = id; createState.editing = null; renderView(); },
  playCard(id) {
    const c = UI.findCard(id);
    endNight();
    state.category = c.cat;
    Store.save();
    setPlaying(true);
    show('play');
    renderPlay();
    showCard(id);
  },
  unfav(id) { state.favorites = state.favorites.filter((x) => x !== id); Store.save(); refresh(); },
  editNote(id) { UI.note(UI.findCard(id), state.notes.find((n) => n.cardId === id)); },
  delNote(id) {
    if (!confirm(t('confirmDel'))) return;
    state.notes = state.notes.filter((n) => n.id !== id);
    Store.save();
    refresh();
  },
  editQ(id) { createState.editing = id; renderView(); window.scrollTo({ top: 0 }); },
  cancelEdit() { createState.editing = null; renderView(); },
  delQ(id) {
    if (!confirm(t('confirmDel'))) return;
    Store.removeQuestion(id);
    if (createState.editing === id) createState.editing = null;
    refresh();
    UI.toast(t('deleted'));
  },
  delCat(id) {
    if (!confirm(t('confirmDelCat'))) return;
    Store.removeCategory(id);
    createState.editing = null;
    if (createState.filter === id) createState.filter = 'all';
    refresh();
    UI.toast(t('deleted'));
  },
  export() { UI.download(new Blob([JSON.stringify({ ...Store.exportData(), ...Extras.backup() }, null, 2)], { type: 'application/json' }), 'conexion-respaldo.json'); },
  import() { $('importFile').click(); },
  resetScore() {
    Object.assign(session, { score: 0, turn: state.starter, liked: [] });
    Store.saveSession();
    if (session.night) endNight();
    UI.status();
    goHome();
    show('play');
  },
  lockNow: lock,
  removePin() { state.pin = null; Store.save(); renderView(); }
};

const forms = {
  note(data, form) {
    const c = UI.findCard(form.dataset.id), text = data.get('text').trim();
    if (!c || !text) return;
    if (Store.setNote({ cardId: c.id, cardText: c.text, cat: c.cat, text, player: UI.playerName(session.turn), date: Date.now() })) {
      UI.closeModal();
      refresh();
      UI.toast(t('saved'));
    }
  },
  question(data, form) {
    const entry = { cat: data.get('cat'), text: data.get('text').trim(), back: data.get('back').trim() };
    if (!entry.text) return;
    const id = form.dataset.id;
    // Sin cupo: se conserva lo escrito y se explica cómo ampliarlo.
    if (!id && !Store.canAddQuestion()) return UI.paywall(state.plan === 'free' ? 'questions' : 'limit');
    if (!Store.upsertQuestion(id, entry)) return;
    createState.editing = null;
    delete session.decks[entry.cat];
    delete session.decks.mix;
    refresh();
    UI.toast(t('saved'));
  },
  category(data) {
    const name = data.get('name').trim();
    if (!name) return;
    if (Store.addCategory({ name, emoji: data.get('emoji').trim() || '💛', color: data.get('color') })) { refresh(); UI.toast(t('saved')); }
  },
  async code(data) {
    const result = await Store.activate(data.get('code'));
    if (result !== 'ok') return UI.toast(t(result === 'already' ? 'already' : 'badCode'));
    session.decks = {};
    Store.saveSession();
    refresh();
    UI.hearts($('toast'), 24);
    UI.toast(`${t('unlocked')} ${t(state.plan)}`);
  },
  settings(data) {
    const before = state.names;
    state.names = [data.get('n1').trim(), data.get('n2').trim()];
    const registered = state.names.every(Boolean) && state.names.some((n, i) => n !== before[i]);
    const starter = Number(data.get('starter'));
    if (starter !== state.starter) { session.turn = starter; Store.saveSession(); }
    state.starter = starter;
    state.timerOn = data.has('timer');
    resetTimer();
    if (!Store.save()) return;
    refresh();
    if (registered) showIntro();
    else UI.toast(t('saved'));
  },
  pin(data) {
    const pin = data.get('pin');
    if (!/^\d{4}$/.test(pin)) return UI.toast(t('pinBad'));
    state.pin = Store.hashPin(pin);
    if (Store.save()) { renderView(); UI.toast(t('saved')); }
  },
  prizes(data) {
    if (wheel.spinning) return;
    const list = data.get('list').split('\n').map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, 10);
    if (list.length < 2) return UI.toast(t('needTwo'));
    state.prizes = list;
    if (Store.save()) { openWheel(); UI.toast(t('saved')); }
  }
};

Object.assign(actions, Live.actions);
Object.assign(forms, Live.forms);
Object.assign(actions, Extras.actions);
Object.assign(forms, Extras.forms);

/* ---------- Eventos ---------- */
// La tarjeta en vivo es un div: se atiende aparte de los botones.
$('view-live').addEventListener('click', (e) => { if (e.target.closest('#liveCard')) actions.liveFlip(); });
$('view-live').addEventListener('keydown', (e) => {
  if (e.target.id === 'liveCard' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); actions.liveFlip(); }
});
document.addEventListener('click', (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  const { act, id, tab, lang } = el.dataset;
  if (act === 'liveCreate') Live.saveName($('liveName').value);
  if (act) actions[act](id);
  else if (lang) setLang(lang);
  else if (tab) {
    // Tocar «Jugar» estando en él vuelve a las categorías.
    if (tab === 'play' && view === 'play' && !session.night) goHome();
    show(tab);
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = e.target.dataset.form;
  if (name) forms[name](new FormData(e.target), e.target);
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'fFilter') { createState.filter = e.target.value; refresh(); }
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  try {
    const file = e.target.files[0];
    if (file.size > 2e6) throw new Error('tamaño');
    const data = JSON.parse(await file.text());
    const skipped = Store.importData(data); // lanza si no es un respaldo de la app
    const extrasSaved = Extras.restore(data);
    refresh();
    if (extrasSaved) UI.toast(skipped ? `${t('partial')} ${skipped}` : t('imported')); // si no, ya se avisó
  } catch { UI.toast(t('badFile')); }
  e.target.value = '';
});

$('card').addEventListener('click', flip);
$('card').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); }
});
$('flipBtn').addEventListener('click', flip);
$('nextBtn').addEventListener('click', () => advance(true));
$('skipBtn').addEventListener('click', () => advance(false));
$('langBtn').addEventListener('click', () => setLang(state.lang === 'es' ? 'en' : 'es'));
$('timerBtn').addEventListener('click', toggleTimer);
$('noteBtn').addEventListener('click', () => actions.editNote(current));
$('shareBtn').addEventListener('click', () => {
  const c = UI.findCard(current), cat = UI.findCat(c.cat);
  UI.shareImage({ kicker: `${cat.emoji} ${cat.name}`, main: c.text, color: cat.color });
});
$('favBtn').addEventListener('click', () => {
  if (state.favorites.includes(current)) {
    state.favorites = state.favorites.filter((x) => x !== current);
  } else {
    state.favorites.push(current);
    UI.hearts($('favBtn'), 12);
    if (!session.liked.includes(current)) { // un punto por tarjeta y sesión
      session.liked.push(current);
      session.score += 1;
      Store.saveSession();
      UI.status();
    }
  }
  Store.save();
  renderCard();
});

$('modalClose').addEventListener('click', UI.closeModal);
$('modal').addEventListener('click', (e) => { // toque en el fondo
  if (e.target !== $('modal')) return;
  const r = $('modal').getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) UI.closeModal();
});
$('pinInput').addEventListener('input', () => {
  const v = $('pinInput').value;
  if (v.length < 4) return;
  if (Store.hashPin(v) === state.pin) {
    $('lock').hidden = true;
    $('app').inert = false;
    if (notice) { UI.toast(notice); notice = ''; }
  }
  else { $('pinErr').textContent = t('wrongPin'); $('pinInput').value = ''; }
});
$('forgotPin').addEventListener('click', () => {
  if (!confirm(t('wipeConfirm'))) return;
  Store.wipe();
  location.reload();
});

// Vuelve a bloquear tras un minuto en segundo plano.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  UI.status();
  if (hiddenAt && Date.now() - hiddenAt > 60000) lock();
});

Store.setErrorHandler(() => UI.toast(t('storageFull')));
renderAll();
if (session.night) { // retoma la Noche de Cita tras recargar
  setPlaying(true);
  if (session.night.i < session.night.ids.length) showCard(session.night.ids[session.night.i]);
}
// Invitación (?sala=XXXX) o sala en curso tras recargar.
const invite = new URLSearchParams(location.search).get('sala');
if (invite) history.replaceState(null, '', location.pathname + location.hash);
if (invite || (session.liveRoom && Live.configured())) openLive(invite);
lock();
receiveCapsule(); // #capsula=... al abrir la app
window.addEventListener('hashchange', receiveCapsule); // o pegado con la app ya abierta

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
