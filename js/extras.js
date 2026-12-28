/* Bucket List y Cápsula del Tiempo. Todo se guarda solo en localStorage. */
(() => {
'use strict';
const BUCKET = 'conexion.bucket';
const CAPSULES = 'conexion.capsules';
const { $ } = UI;

const TEXTS = {
  es: {
    localNote: '🔒 Estos datos se guardan solo en este navegador y dispositivo (localStorage). Si borras los datos del navegador, se pierden.',
    del: 'Eliminar',
    bucketTitle: 'Bucket List de Pareja', bucketDesc: 'Sus metas y citas pendientes, una por una.',
    newGoal: 'Nueva meta o cita', goalPh: 'Ej. Aprender a bailar salsa', catOptional: 'Categoría (opcional)', noCat: 'Sin categoría',
    travel: 'Viaje', date: 'Cita', home: 'En casa', adventure: 'Aventura',
    add: 'Agregar', all: 'Todas', pending: 'Pendientes', done: 'Hechas', completed: 'completadas',
    progress: 'Progreso de pareja', toggle: 'Marcar o desmarcar',
    emptyAll: 'Su lista está vacía. Agreguen la primera meta.', emptyPending: 'No queda nada pendiente. ¡Bien hecho!', emptyDone: 'Todavía no han completado ninguna.',
    confirmGoal: '¿Eliminar esta meta?',
    seeds: ['Viajar a la playa', 'Cocinar sushi juntos', 'Ver una lluvia de estrellas', 'Hacer un picnic al atardecer', 'Noche de juegos sin celular'],
    capsuleTitle: 'Cápsula del Tiempo', capsuleDesc: 'Un mensaje que solo se abre en el futuro.',
    newCapsule: 'Nueva cápsula', title: 'Título', titlePh: 'Para nuestro próximo aniversario',
    from: 'De (opcional)', to: 'Para (opcional)', fromShort: 'De', toShort: 'Para',
    message: 'Mensaje o carta', messagePh: 'Escribe lo que quieres que lean ese día…', openDate: 'Fecha de apertura',
    seal: 'Sellar cápsula', yours: 'Sus cápsulas', empty: 'Aún no hay cápsulas.',
    locked: 'Bloqueada', opensOn: 'Se abre el', day: 'día', days: 'días',
    ready: '¡Lista para abrir!', open: 'Abrir carta', opened: 'Abierta',
    futureOnly: 'Elige una fecha futura.', sealed: 'Cápsula sellada 🔒',
    confirmCapsule: '¿Eliminar esta cápsula? No se puede recuperar.',
    send: 'Enviar a mi pareja', shareText: '💌 Te envié una cápsula del tiempo. Ábrela aquí:',
    linkCopied: '¡Enlace copiado!', copyManual: 'Copia este enlace y envíaselo a tu pareja:',
    received: '¡Recibiste una cápsula del tiempo!', badLink: 'El enlace de la cápsula está incompleto o no es válido.'
  },
  en: {
    localNote: '🔒 This data is stored only in this browser and device (localStorage). Clearing browser data will erase it.',
    del: 'Delete',
    bucketTitle: 'Couple Bucket List', bucketDesc: 'Your pending goals and dates, one by one.',
    newGoal: 'New goal or date', goalPh: 'E.g. Learn to dance salsa', catOptional: 'Category (optional)', noCat: 'No category',
    travel: 'Travel', date: 'Date', home: 'At home', adventure: 'Adventure',
    add: 'Add', all: 'All', pending: 'Pending', done: 'Done', completed: 'completed',
    progress: 'Couple progress', toggle: 'Check or uncheck',
    emptyAll: 'Your list is empty. Add your first goal.', emptyPending: 'Nothing pending. Well done!', emptyDone: 'You have not completed any yet.',
    confirmGoal: 'Delete this goal?',
    seeds: ['Trip to the beach', 'Cook sushi together', 'Watch a meteor shower', 'Have a sunset picnic', 'Phone-free game night'],
    capsuleTitle: 'Time Capsule', capsuleDesc: 'A message that only opens in the future.',
    newCapsule: 'New capsule', title: 'Title', titlePh: 'For our next anniversary',
    from: 'From (optional)', to: 'To (optional)', fromShort: 'From', toShort: 'To',
    message: 'Message or letter', messagePh: 'Write what you want to read that day…', openDate: 'Opening date',
    seal: 'Seal capsule', yours: 'Your capsules', empty: 'No capsules yet.',
    locked: 'Locked', opensOn: 'Opens on', day: 'day', days: 'days',
    ready: 'Ready to open!', open: 'Open letter', opened: 'Opened',
    futureOnly: 'Pick a future date.', sealed: 'Capsule sealed 🔒',
    confirmCapsule: 'Delete this capsule? It cannot be recovered.',
    send: 'Send to partner', shareText: '💌 I sent you a time capsule. Open it here:',
    linkCopied: 'Link copied!', copyManual: 'Copy this link and send it to your partner:',
    received: 'You received a time capsule!', badLink: 'The capsule link is incomplete or not valid.'
  }
};

const CATS = { travel: '✈️', date: '🌹', home: '🏠', adventure: '🧭' };
const SEED_CATS = ['travel', 'home', 'adventure', 'date', 'home'];

const t = (k) => TEXTS[Store.state.lang][k];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Almacenamiento ---------- */
function read(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key));
    return Array.isArray(list) ? list.filter((x) => x && typeof x === 'object') : null;
  } catch { return null; }
}
function write(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); return true; }
  catch { UI.toast(UI.t('storageFull')); return false; }
}
// Las ideas iniciales guardan su posición, no el texto: así cambian de idioma.
const goals = () => read(BUCKET) || SEED_CATS.map((cat, i) => ({ id: 'seed' + i, seed: i, cat, done: false }));
const capsules = () => read(CAPSULES) || [];

const head = (title) => `<button class="back-link" data-act="extrasBack">← ${esc(UI.t('modes'))}</button><h2>${esc(title)}</h2>`;
const note = () => `<p class="muted local-note">${esc(t('localNote'))}</p>`;

/* ---------- Bucket List ---------- */
let filter = 'all';

function bucketView() {
  $('view-bucket').innerHTML = `${head(t('bucketTitle'))}
    <div id="bucketProgress"></div>
    <form data-form="bucket">
      <label for="bTitle">${esc(t('newGoal'))}</label><input id="bTitle" name="title" maxlength="80" placeholder="${esc(t('goalPh'))}" required>
      <label for="bCat">${esc(t('catOptional'))}</label>
      <select id="bCat" name="cat"><option value="">${esc(t('noCat'))}</option>${Object.keys(CATS).map((c) => `<option value="${c}">${CATS[c]} ${esc(t(c))}</option>`).join('')}</select>
      <div class="row"><button class="btn gold">${esc(t('add'))}</button></div>
    </form>
    <div id="bucketList"></div>${note()}`;
  bucketList();
}

function bucketList(animate) {
  const all = goals(), done = all.filter((g) => g.done).length;
  const percent = all.length ? Math.round(done / all.length * 100) : 0;
  $('bucketProgress').innerHTML = `<div class="progress-box">
    <p><span>${esc(t('progress'))}</span><b>${done} / ${all.length} ${esc(t('completed'))} — ${percent}%</b></p>
    <div class="bar" role="progressbar" aria-label="${esc(t('progress'))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div></div>`;
  const shown = all.filter((g) => filter === 'all' || (filter === 'done') === !!g.done);
  const tab = (id) => `<button data-act="bucketFilter" data-id="${id}" class="${filter === id ? 'on' : ''}" aria-pressed="${filter === id}">${esc(t(id))}</button>`;
  const empty = { all: 'emptyAll', pending: 'emptyPending', done: 'emptyDone' }[filter];
  $('bucketList').innerHTML = `<div class="segmented goal-filter">${['all', 'pending', 'done'].map(tab).join('')}</div>` +
    (shown.map((g) => {
      const title = g.seed === undefined ? g.title : t('seeds')[g.seed];
      return `<div class="item goal ${g.done ? 'is-done' : ''} ${g.id === animate ? 'just' : ''}">
        <button class="tick" data-act="bucketToggle" data-id="${esc(g.id)}" aria-pressed="${!!g.done}" aria-label="${esc(t('toggle'))}: ${esc(title)}">${g.done ? '✓' : ''}</button>
        <div><p>${esc(title)}</p>${CATS[g.cat] ? `<small>${CATS[g.cat]} ${esc(t(g.cat))}</small>` : ''}</div>
        <button class="icon" data-act="bucketDelete" data-id="${esc(g.id)}" aria-label="${esc(t('del'))}: ${esc(title)}">✕</button></div>`;
    }).join('') || `<p class="muted center-text">${esc(t(empty))}</p>`);
}

/* ---------- Cápsula del Tiempo ---------- */
// La fecha elegida se abre a las 00:00 hora local.
function openTime(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function countdown(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000));
  const days = Math.floor(min / 1440);
  return `${days} ${t(days === 1 ? 'day' : 'days')} · ${Math.floor(min / 60) % 24} h · ${min % 60} min`;
}

function capsuleView() {
  $('view-capsule').innerHTML = `${head(t('capsuleTitle'))}
    <form data-form="capsule">
      <h3>${esc(t('newCapsule'))}</h3>
      <label for="kTitle">${esc(t('title'))}</label><input id="kTitle" name="title" maxlength="80" placeholder="${esc(t('titlePh'))}" required>
      <div class="row names"><div><label for="kFrom">${esc(t('from'))}</label><input id="kFrom" name="from" maxlength="30"></div>
      <div><label for="kTo">${esc(t('to'))}</label><input id="kTo" name="to" maxlength="30"></div></div>
      <label for="kText">${esc(t('message'))}</label><textarea id="kText" name="text" maxlength="3000" placeholder="${esc(t('messagePh'))}" required></textarea>
      <label for="kDate">${esc(t('openDate'))}</label><input id="kDate" name="day" type="date" min="${tomorrow()}" required>
      <div class="row"><button class="btn gold">${esc(t('seal'))}</button></div>
    </form>
    <h3 class="group">${esc(t('yours'))}</h3>
    <div id="capsuleList"></div>${note()}`;
  capsuleList();
}

let readyCount = 0;
const countReady = (list) => list.filter((c) => openTime(c.day) <= Date.now()).length;

function capsuleList(animate) {
  const list = capsules().sort((a, b) => openTime(a.day) - openTime(b.day));
  readyCount = countReady(list);
  $('capsuleList').innerHTML = list.map((c) => {
    const at = openTime(c.day), ready = at <= Date.now(), opened = ready && c.opened;
    const names = [c.from && `${t('fromShort')}: ${c.from}`, c.to && `${t('toShort')}: ${c.to}`].filter(Boolean).join(' · ');
    const date = new Date(at).toLocaleDateString(Store.state.lang, { dateStyle: 'long' });
    const state = opened ? `<small>💌 ${esc(t('opened'))} · ${esc(date)}</small><p class="note letter ${c.id === animate ? 'unfold' : ''}">${esc(c.text)}</p>`
      : ready ? `<p class="ready">✨ ${esc(t('ready'))}</p><div class="row"><button class="btn gold" data-act="capsuleOpen" data-id="${esc(c.id)}">${esc(t('open'))}</button></div>`
      : `<small>${esc(t('locked'))} · ${esc(t('opensOn'))} ${esc(date)}</small><p class="countdown" data-at="${at}">${esc(countdown(at - Date.now()))}</p>`;
    return `<div class="item capsule ${ready ? 'is-ready' : ''}">
      <div class="capsule-head"><span aria-hidden="true">${opened ? '💌' : ready ? '🔓' : '🔒'}</span>
      <div><h3>${esc(c.title)}</h3>${names ? `<small>${esc(names)}</small>` : ''}</div>
      <button class="icon" data-act="capsuleDelete" data-id="${esc(c.id)}" aria-label="${esc(t('del'))}: ${esc(c.title)}">✕</button></div>
      ${state}
      <div class="row"><button class="btn ghost" data-act="capsuleSend" data-id="${esc(c.id)}">📤 ${esc(t('send'))}</button></div></div>`;
  }).join('') || `<p class="muted">${esc(t('empty'))}</p>`;
}

// Actualiza los contadores sin repintar el formulario; se detiene al salir de la vista.
let clock = null;
function tick() {
  if ($('view-capsule').hidden) { clearInterval(clock); clock = null; return; }
  if (countReady(capsules()) !== readyCount) return capsuleList();
  document.querySelectorAll('#capsuleList [data-at]').forEach((el) => {
    const text = countdown(el.dataset.at - Date.now());
    if (el.textContent !== text) el.textContent = text;
  });
}

/* ---------- Enviar y recibir por enlace ---------- */
// Los datos viajan dentro del propio enlace (#capsula=...), en Base64 URL-safe sobre UTF-8.
// El bloqueo por fecha lo aplica la app: esto no es cifrado.
function encode(c) {
  const json = JSON.stringify({ id: c.id, title: c.title, text: c.text, day: c.day, from: c.from, to: c.to });
  const binary = Array.from(new TextEncoder().encode(json), (b) => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Devuelve null si el enlace está cortado o alterado.
function decode(code) {
  try {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return cleanCapsule(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch { return null; }
}
const capsuleLink = (c) => `${location.href.split(/[?#]/)[0]}#capsula=${encode(c)}`;

async function copyLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    UI.toast(t('linkCopied'));
  } catch { // sin permiso o sin portapapeles: se muestra para copiarlo a mano
    UI.openModal(t('send'), `<p>${esc(t('copyManual'))}</p><textarea id="capsuleLink" rows="5" readonly>${esc(url)}</textarea>`);
    $('capsuleLink').select();
  }
}

// Guarda la cápsula que venga en la dirección. Devuelve null si no hay ninguna.
function receive() {
  const match = /^#capsula=([\w-]*)/.exec(location.hash);
  if (!match) return null;
  // Se limpia la dirección para que no se importe otra vez al recargar.
  const clear = () => history.replaceState(history.state, '', location.pathname + location.search);
  const c = decode(match[1]);
  if (!c) { clear(); return { ok: false, message: t('badLink') }; }
  const list = capsules();
  const same = (x) => x.id === c.id || ['title', 'text', 'day', 'from', 'to'].every((k) => x[k] === c[k]);
  // Si no se pudo guardar, el enlace se conserva para reintentar (write ya avisó).
  if (!list.some(same) && !write(CAPSULES, list.concat(c))) return { ok: false };
  clear();
  return { ok: true, message: t('received') };
}

/* ---------- Acciones y formularios ---------- */
const actions = {
  bucketFilter(id) { filter = id; bucketList(); },
  bucketToggle(id) {
    const list = goals(), goal = list.find((g) => g.id === id);
    if (!goal) return;
    goal.done = !goal.done;
    if (!write(BUCKET, list)) return;
    bucketList(id);
    const el = document.querySelector(`#bucketList .tick[data-id="${CSS.escape(id)}"]`);
    if (el) el.focus({ preventScroll: true });
    if (el && goal.done) UI.hearts(el, 10);
  },
  bucketDelete(id) {
    if (!confirm(t('confirmGoal'))) return;
    if (write(BUCKET, goals().filter((g) => g.id !== id))) bucketList();
  },
  capsuleOpen(id) {
    const list = capsules(), c = list.find((x) => x.id === id);
    if (!c || openTime(c.day) > Date.now()) return;
    c.opened = true;
    if (!write(CAPSULES, list)) return;
    capsuleList(id);
    UI.hearts($('view-capsule').querySelector('.letter.unfold'), 24);
  },
  capsuleSend(id) {
    const c = capsules().find((x) => x.id === id);
    if (!c) return;
    const url = capsuleLink(c);
    // En celular se abre el menú de compartir (WhatsApp, etc.); en computadora se copia.
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      navigator.share({ title: c.title, text: t('shareText'), url })
        .catch((e) => { if (e.name !== 'AbortError') copyLink(url); });
    } else copyLink(url);
  },
  capsuleDelete(id) {
    if (!confirm(t('confirmCapsule'))) return;
    if (write(CAPSULES, capsules().filter((c) => c.id !== id))) capsuleList();
  }
};

const forms = {
  bucket(data, form) {
    const title = data.get('title').trim();
    if (!title) return;
    const id = uid();
    if (!write(BUCKET, goals().concat({ id, title, cat: data.get('cat'), done: false }))) return;
    form.reset();
    if (filter === 'done') filter = 'all'; // para que se vea lo recién agregado
    bucketList(id);
  },
  capsule(data, form) {
    const title = data.get('title').trim(), text = data.get('text').trim(), day = data.get('day');
    if (!title || !text) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(openTime(day) > Date.now())) return UI.toast(t('futureOnly'));
    const entry = { id: uid(), title, text, day, from: data.get('from').trim(), to: data.get('to').trim(), opened: false };
    if (!write(CAPSULES, capsules().concat(entry))) return;
    form.reset();
    capsuleList();
    UI.toast(t('sealed'));
  }
};

function render(view) {
  if (view === 'bucket') bucketView();
  if (view === 'capsule') {
    capsuleView();
    if (!clock) clock = setInterval(tick, 1000);
  }
}

/* ---------- Respaldo ---------- */
const validId = (x) => x && typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// Valida una cápsula que viene de fuera (respaldo o enlace). Devuelve null si no sirve.
function cleanCapsule(c) {
  if (!validId(c)) return null;
  const out = {
    id: c.id, title: str(c.title, 80), text: str(c.text, 3000), day: str(c.day, 10),
    from: str(c.from, 30), to: str(c.to, 30), opened: c.opened === true
  };
  return out.title && out.text && /^\d{4}-\d{2}-\d{2}$/.test(out.day) && !Number.isNaN(openTime(out.day)) ? out : null;
}

const backup = () => ({ bucket: goals(), capsules: capsules() });

// Combina por ID sin borrar nada. Un respaldo antiguo, sin estos campos, no cambia nada.
// Devuelve false si no se pudo guardar.
function restore(data) {
  const merge = (old, incoming, flag) => {
    const map = new Map(old.map((x) => [x.id, x]));
    incoming.forEach((x) => map.set(x.id, { ...x, [flag]: x[flag] || !!(map.get(x.id) || {})[flag] }));
    return [...map.values()];
  };
  let ok = true;

  if (Array.isArray(data.bucket)) {
    const incoming = data.bucket.filter(validId).map((g) => {
      const goal = { id: g.id, cat: Object.keys(CATS).includes(g.cat) ? g.cat : '', done: g.done === true };
      if (Number.isInteger(g.seed) && g.seed >= 0 && g.seed < SEED_CATS.length) goal.seed = g.seed;
      else goal.title = str(g.title, 80);
      return goal;
    }).filter((g) => g.seed !== undefined || g.title);
    // Lista sin usar en este dispositivo: se respetan las ideas que se borraron en el respaldo.
    ok = write(BUCKET, merge(read(BUCKET) || [], incoming, 'done')) && ok;
  }

  if (Array.isArray(data.capsules)) {
    const incoming = data.capsules.map(cleanCapsule).filter(Boolean);
    ok = write(CAPSULES, merge(capsules(), incoming, 'opened')) && ok;
  }
  return ok;
}

window.Extras = { t, render, actions, forms, backup, restore, receive };
})();
