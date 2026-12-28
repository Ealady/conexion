/* Todo lo que pinta en pantalla. No cambia datos. */
(() => {
'use strict';
const { state, session } = Store;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const t = (k) => DATA.TEXTS[state.lang][k];
const isLink = (url) => /^https:\/\//.test(url || '');

/* ---------- Consultas ---------- */
const categories = () => DATA.CATEGORIES.map((c) => ({ ...c, name: c[state.lang] })).concat(state.cats);
const findCat = (id) => categories().find((c) => c.id === id) || { id, name: '—', emoji: '❔', color: '#C5A059' };
const playerName = (i) => state.names[i] || `${t('player')} ${i + 1}`;
const localized = (c) => ({ id: c.id, cat: c.cat, tier: c.tier, night: c.night, ...c[state.lang] });
const ownCards = () => state.questions.map((q) => ({ ...q, tier: 'free', night: false }));
// Solo las tarjetas que el plan permite ver.
const cards = () => DATA.CARDS.filter((c) => Store.canUse(c.tier)).map(localized).concat(ownCards());
const findCard = (id) => cards().find((c) => c.id === id);
const inCategory = (id) => (c) => !c.night && (id === 'mix' || c.cat === id);
const pool = () => cards().filter(inCategory(state.category));
const counts = (id) => ({
  available: cards().filter(inCategory(id)).length,
  total: DATA.CARDS.map(localized).concat(ownCards()).filter(inCategory(id)).length
});

/* ---------- Jugar ---------- */
function status() {
  $('turnName').textContent = playerName(session.turn);
  $('score').textContent = session.score;
  const streak = Store.streak();
  $('streak').hidden = !streak;
  $('streak').textContent = `🔥 ${streak}`;
  $('streak').title = t('streak');
  $('streak').setAttribute('aria-label', `${t('streak')}: ${streak}`);
}

// "30 tarjetas", o "30 / 70 tarjetas" si el plan no las incluye todas.
function deckCount(id) {
  const { available, total } = counts(id);
  const word = t(total === 1 ? 'cardOne' : 'cardMany');
  return available === total ? `${total} ${word}` : `${available} / ${total} ${word}`;
}

function home() {
  $('mixCount').textContent = deckCount('mix');
  const deck = (c) => `<button class="deck" data-act="openCategory" data-id="${esc(c.id)}" style="--c:${esc(c.color)};--tint:${esc(c.color)}2e;--edge:${esc(c.color)}59">
    <span class="deck-emoji" aria-hidden="true">${esc(c.emoji)}</span>
    <span><b>${esc(c.name)}</b><small>${esc(deckCount(c.id))}</small></span></button>`;
  $('deckGrid').innerHTML = categories().map(deck).join('') +
    `<button class="deck add" data-act="newCategory"><span class="deck-emoji" aria-hidden="true">${Store.canAddCategory() ? '➕' : '🔒'}</span>
    <span><b>+ ${esc(t('catNew'))}</b><small>${esc(t('catHint'))}</small></span></button>`;
}

function card(c) {
  const cat = findCat(c ? c.cat : state.category);
  $('card').style.setProperty('--c', cat.color);
  $('badge').textContent = c ? `${cat.emoji} ${cat.name}` : '';
  $('qFront').textContent = c ? c.text : t('empty');
  $('qBack').textContent = c ? (c.back || t('noBack')) : t('empty');
  ['favBtn', 'noteBtn', 'shareBtn', 'flipBtn', 'nextBtn', 'skipBtn'].forEach((id) => { $(id).disabled = !c; });
  const fav = !!c && state.favorites.includes(c.id);
  $('favBtn').setAttribute('aria-pressed', fav);
  $('favBtn').textContent = fav ? '♥' : '♡';
  const n = counts(state.category);
  $('counter').textContent = `${n.available} / ${n.total}`;
  $('counter').title = t('available');
}

function night() {
  const n = session.night;
  const over = !!n && n.i >= n.ids.length;
  $('backBtn').hidden = !!n;
  $('counter').hidden = !!n;
  $('nightBar').hidden = !n;
  $('summary').hidden = !over;
  $('table').hidden = over;
  if (!n) return;
  const current = !over && findCard(n.ids[n.i]);
  $('nightLabel').textContent = over ? t('night') : `${t('nightOf')} ${n.i + 1}/${n.ids.length}${current ? ' · ' + findCat(current.cat).name : ''}`;
  $('nightFill').style.width = (n.i / n.ids.length * 100) + '%';
  if (!over) return;
  const favs = n.ids.filter((id) => state.favorites.includes(id)).length;
  const sample = Store.plan().nightCards < 15;
  $('summary').innerHTML = `<h2>${esc(t('summary'))}</h2><p>${esc(playerName(0))} ♥ ${esc(playerName(1))}</p>
    <p class="big">${session.score - n.base}</p><p>${esc(t('points'))}</p>
    <p class="muted">${esc(t('doneCount'))}: ${n.done}/${n.ids.length} · ${esc(t('favCount'))}: ${favs}</p>
    ${sample ? `<p>${esc(t('sample'))}</p>${btn('paywall', t('fullNight'), 'night', 'gold')}` : ''}
    ${btn('nightShare', t('shareResult'), null, sample ? 'ghost' : 'gold')}
    ${btn('nightAgain', t('again'))}
    <button class="link" data-act="nightExit">${esc(t('explore'))}</button>`;
}

function timer(left, running) {
  $('timer').hidden = !state.timerOn;
  $('timerNum').textContent = Math.ceil(left);
  $('timerFill').style.width = (left / 60 * 100) + '%';
  $('timerBtn').textContent = running ? t('pause') : left === 0 ? t('timeUp') : left < 60 ? t('resume') : t('startTimer');
}

/* ---------- Piezas ---------- */
const btn = (act, label, id, cls = 'ghost') =>
  `<button type="button" class="btn ${cls}" data-act="${act}" ${id ? `data-id="${esc(id)}"` : ''}>${esc(label)}</button>`;
const options = (selected) => categories().map((c) =>
  `<option value="${esc(c.id)}" ${c.id === selected ? 'selected' : ''}>${esc(c.emoji)} ${esc(c.name)}</option>`).join('');
const tag = (id) => { const c = findCat(id); return `<small>${esc(c.emoji)} ${esc(c.name)}</small>`; };
const date = (ms) => new Date(ms).toLocaleString(state.lang, { dateStyle: 'medium', timeStyle: 'short' });
const buyButton = (id, cls) => isLink(CONFIG.plans[id].buyUrl)
  ? `<a class="btn ${cls}" href="${esc(CONFIG.plans[id].buyUrl)}" target="_blank" rel="noopener noreferrer">${esc(t('getCode'))}</a>`
  : btn('noLink', t('getCode'), null, cls);
// Cantidades reales del banco, para que los textos de los planes nunca se desfasen.
const amounts = () => {
  const bank = DATA.CARDS.filter((c) => !c.night);
  const perCategory = (tier) => Math.min(...DATA.CATEGORIES.map((cat) => bank.filter((c) => c.cat === cat.id && c.tier === tier).length));
  const plus = perCategory('plus'), total = perCategory('total');
  return { free: bank.filter((c) => c.tier === 'free').length, plus, total, paid: plus + total };
};
const fill = (text) => { const n = amounts(); return text.replace(/\{(\w+)\}/g, (m, k) => n[k] ?? m); };
const planCard = (id, actions) => {
  const p = CONFIG.plans[id];
  return `<article class="plan ${p.popular ? 'popular' : ''}">
    ${p.popular ? `<span class="ribbon">${esc(t('popular'))}</span>` : ''}
    <header><h3>${esc(t(id))}</h3><strong>${esc(p.price)}</strong></header>
    <ul>${t('feat_' + id).map((f) => `<li>${esc(fill(f))}</li>`).join('')}</ul>
    ${actions}</article>`;
};

/* ---------- Vistas ---------- */
function modes() {
  const mode = (act, icon, title, desc, badge = '') =>
    `<button class="mode" data-act="${act}"><span class="mode-icon">${icon}</span><span><b>${esc(title)}</b><small>${esc(desc)}</small></span>${badge}</button>`;
  const linked = DATA.IDEAS.some((x) => isLink(x.url));
  $('view-modes').innerHTML = `<h2>${esc(t('modesTitle'))}</h2>
    ${mode('nightStart', '🌙', t('night'), Store.plan().nightCards < 15 ? t('nightFree') : t('nightDesc'))}
    ${mode('roulette', '🎡', t('roulette'), t('rouletteDesc'))}
    ${mode('live', '📱', t('live'), t('liveDesc'), window.Live && Live.code ? `<em>${esc(Live.code)}</em>` : '')}
    ${mode('bucket', '📝', Extras.t('bucketTitle'), Extras.t('bucketDesc'))}
    ${mode('capsule', '⏳', Extras.t('capsuleTitle'), Extras.t('capsuleDesc'))}
    <details class="ideas"><summary>💡 ${esc(t('ideasTitle'))}</summary>
      ${DATA.IDEAS.map((x) => `<div class="item"><h3>${esc(x.emoji)} ${esc(x[state.lang].title)}</h3><p>${esc(x[state.lang].text)}</p>
        ${isLink(x.url) ? `<a class="btn ghost" href="${esc(x.url)}" target="_blank" rel="sponsored noopener noreferrer">${esc(t('see'))}</a>` : ''}</div>`).join('')}
      ${linked ? `<p class="muted">${esc(t('affiliate'))}</p>` : ''}
    </details>`;
}

function create({ tab, editing, filter }) {
  const tabBtn = (id) => `<button data-act="createTab" data-id="${id}" class="${tab === id ? 'on' : ''}" aria-pressed="${tab === id}">${esc(t(id))}</button>`;
  let body;
  if (tab === 'favorites') {
    body = state.favorites.map(findCard).filter(Boolean).map((c) =>
      `<div class="item">${tag(c.cat)}<p>${esc(c.text)}</p><div class="row">${btn('playCard', t('play'), c.id)}${btn('unfav', t('remove'), c.id, 'ghost danger')}</div></div>`
    ).join('') || `<p class="muted">${esc(t('noFavs'))}</p>`;
  } else if (tab === 'diary') {
    body = state.notes.slice().sort((a, b) => b.date - a.date).map((n) => {
      const c = findCard(n.cardId);
      return `<div class="item">${tag(n.cat)}<p>${esc(c ? c.text : n.cardText)}</p><p class="note">${esc(n.text)}</p>
        <small>${esc(n.player)} · ${esc(date(n.date))}</small>
        <div class="row">${c ? btn('editNote', t('edit'), n.cardId) : ''}${btn('delNote', t('del'), n.id, 'ghost danger')}</div></div>`;
    }).join('') || `<p class="muted">${esc(t('noNotes'))}</p>`;
  } else {
    body = questions(editing, filter);
  }
  $('view-create').innerHTML = `<h2>${esc(t('create'))}</h2>
    <div class="segmented">${tabBtn('favorites')}${tabBtn('diary')}${tabBtn('questions')}</div>${body}`;
}

function questions(editing, filter) {
  const q = state.questions.find((x) => x.id === editing);
  const selected = q ? q.cat : (state.category !== 'mix' ? state.category : 'ice');
  const mine = state.questions.filter((x) => filter === 'all' || x.cat === filter);
  const max = Store.plan().maxQuestions;
  const meter = max === Infinity ? `${state.questions.length} · ${t('unlimited')}` : `${state.questions.length} / ${max} ${t('used')}`;
  return `<p class="meter"><span>${esc(t('myQuestions'))}</span><b>${esc(meter)}</b></p>
    <form data-form="question" data-id="${esc(q ? q.id : '')}">
      <h3>${esc(t(q ? 'editQ' : 'addQ'))}</h3>
      <label for="fCat">${esc(t('category'))}</label><select id="fCat" name="cat">${options(selected)}</select>
      <label for="fText">${esc(t('qText'))}</label><textarea id="fText" name="text" maxlength="400" required>${esc(q ? q.text : '')}</textarea>
      <label for="fBack">${esc(t('qBack'))}</label><textarea id="fBack" name="back" maxlength="400">${esc(q ? q.back : '')}</textarea>
      <div class="row"><button class="btn gold">${esc(t('save'))}</button>${q ? btn('cancelEdit', t('cancel')) : ''}</div>
    </form>
    <label for="fFilter">${esc(t('filter'))}</label>
    <select id="fFilter"><option value="all">${esc(t('all'))}</option>${options(filter)}</select>
    ${mine.map((x) => `<div class="item">${tag(x.cat)}<p>${esc(x.text)}</p>${x.back ? `<p class="note">${esc(x.back)}</p>` : ''}
      <div class="row">${btn('editQ', t('edit'), x.id)}${btn('delQ', t('del'), x.id, 'ghost danger')}</div></div>`).join('') || `<p class="muted">${esc(t('noQs'))}</p>`}
    <h3 id="catSection">${esc(t('myCats'))}</h3>
    ${Store.canAddCategory() ? `<form data-form="category">
        <label for="cName">${esc(t('catName'))}</label><input id="cName" name="name" maxlength="30" required>
        <div class="row"><div><label for="cEmoji">${esc(t('catEmoji'))}</label><input id="cEmoji" name="emoji" maxlength="8" value="💛" required></div>
        <div><label for="cColor">${esc(t('catColor'))}</label><input id="cColor" name="color" type="color" value="#e07a8a"></div></div>
        <div class="row"><button class="btn gold">${esc(t('catNew'))}</button></div></form>`
      : `<button class="locked" data-act="paywall" data-id="category">🔒 ${esc(t('catLocked'))}</button>`}
    ${state.cats.map((c) => `<div class="item"><p>${esc(c.emoji)} ${esc(c.name)}</p><div class="row">${btn('delCat', t('del'), c.id, 'ghost danger')}</div></div>`).join('')}`;
}

function plans() {
  const rank = Store.plan().rank;
  const actions = (id) => state.plan === id ? `<p class="badge-current">✓ ${esc(t('current'))}</p>`
    : CONFIG.plans[id].rank > rank ? buyButton(id, CONFIG.plans[id].popular ? 'gold' : 'ghost') : '';
  $('view-plans').innerHTML = `<h2>${esc(t('plans'))}</h2>
    ${['free', 'plus', 'total'].map((id) => planCard(id, actions(id))).join('')}
    <form data-form="code" class="group">
      <label for="code">${esc(t('code'))}</label>
      <div class="row"><input id="code" name="code" class="code" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" required><button class="btn gold">${esc(t('unlock'))}</button></div>
      <p class="muted">${esc(t('oneTime'))}</p>
    </form>

    <h2>${esc(t('settings'))}</h2>
    <section class="group"><label>${esc(t('language'))}</label>
      <div class="segmented">${[['es', 'Español'], ['en', 'English']].map(([l, n]) => `<button data-lang="${l}" class="${state.lang === l ? 'on' : ''}" aria-pressed="${state.lang === l}">${n}</button>`).join('')}</div>
    </section>
    <form data-form="settings" class="group">
      <label for="n1">${esc(t('name1'))}</label><input id="n1" name="n1" maxlength="20" value="${esc(state.names[0])}">
      <label for="n2">${esc(t('name2'))}</label><input id="n2" name="n2" maxlength="20" value="${esc(state.names[1])}">
      <label for="st">${esc(t('starter'))}</label>
      <select id="st" name="starter">${[0, 1].map((i) => `<option value="${i}" ${state.starter === i ? 'selected' : ''}>${esc(playerName(i))}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" name="timer" ${state.timerOn ? 'checked' : ''}> ${esc(t('timerOpt'))}</label>
      <div class="row"><button class="btn gold">${esc(t('save'))}</button>${btn('resetScore', t('resetScore'))}</div>
    </form>
    <section class="group"><h3>${esc(t('privacyLock'))}</h3><p class="muted">${esc(t('pinNote'))}</p>
      ${state.pin ? `<div class="row">${btn('lockNow', t('lockNow'))}${btn('removePin', t('removePin'), null, 'ghost danger')}</div>`
        : `<form data-form="pin"><label for="np">${esc(t('newPin'))}</label>
           <div class="row"><input id="np" name="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" required><button class="btn ghost">${esc(t('setPin'))}</button></div></form>`}
    </section>
    <section class="group"><h3>${esc(t('backup'))}</h3><p class="muted">${esc(t('backupHelp'))}</p>
      <div class="row">${btn('export', t('export'))}${btn('import', t('import'))}</div>
      <input type="file" id="importFile" accept=".json,application/json" hidden>
    </section>
    <section class="group"><h3>${esc(t('help'))}</h3>${t('info')}
      <div class="legal">${['privacy', 'terms', 'contact'].map((id) => `<button class="link" data-act="legal" data-id="${id}">${esc(t(id))}</button>`).join('')}</div>
    </section>`;
}

/* ---------- Modales ---------- */
function openModal(title, html) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = html;
  if (!$('modal').open) $('modal').showModal();
  $('modal').scrollTop = 0;
}
const closeModal = () => { if ($('modal').open) $('modal').close(); };

function paywall(reason) {
  const offers = ['plus', 'total'].filter((id) => CONFIG.plans[id].rank > Store.plan().rank);
  openModal(t('pay_' + reason), `<p>${esc(t('payText'))}</p>
    ${offers.map((id) => planCard(id, buyButton(id, CONFIG.plans[id].popular ? 'gold' : 'ghost'))).join('')}
    ${btn('haveCode', t('haveCode'))}
    <button class="link center" data-act="closeModal">${esc(t('notNow'))}</button>`);
}

const note = (c, previous) => openModal(t('note'), `<form data-form="note" data-id="${esc(c.id)}"><p>${esc(c.text)}</p>
  <textarea name="text" maxlength="2000" placeholder="${esc(t('notePh'))}" required>${esc(previous ? previous.text : '')}</textarea>
  <div class="row"><button class="btn gold">${esc(t('save'))}</button></div></form>`);

const legal = (id) => openModal(t(id), id === 'contact'
  ? `<p>${esc(t('contactText'))} <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a></p>`
  : t(id + 'Text'));

/* ---------- Modo en Vivo ---------- */
// Solo se reconstruye cuando cambia de pantalla (así no se corta el volteo ni se borra lo que se escribe).
let liveKey = '';
function patch(key, html) {
  const root = $('view-live');
  if (liveKey === key && root.childElementCount) return false;
  liveKey = key;
  root.innerHTML = html;
  return true;
}
const liveHead = (title, back = true) => `<div class="live-head">${back ? `<button class="back-link" data-act="liveExit">← ${esc(t('modes'))}</button>` : ''}<h2>${esc(title)}</h2></div>`;

function live(m) {
  const lang = state.lang;
  if (!m.configured) {
    return patch(`setup-${lang}-${m.showSetup}`, `${liveHead(t('live'))}<p class="notice">${esc(t('liveMissing'))}</p>
      <div class="row">${btn('liveSetup', t('liveSteps'), null, 'gold')}</div>
      ${m.showSetup ? `<ol class="steps">${t('steps').map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}`);
  }
  if (!m.code || !m.room) return liveLobby(m);
  const players = m.room.players, ready = !!players.p1;
  const away = ready && ['p0', 'p1'].find((s) => s !== m.slot && !players[s].online);
  const status = !ready ? t('waiting') : away ? `${m.nameOf(away)} ${t('offline')}`
    : `${t('connected')}: ${m.nameOf('p0')} ${t('and')} ${m.nameOf('p1')}`;
  const mode = ready ? m.room.mode : 'lobby';
  const g = m.room.guess;
  const screen = mode === 'cards' && m.room.cards ? `cards-${lang}`
    : mode === 'guess' && g ? guessKey(m) : `room-${lang}-${ready}`;
  const fresh = patch(`${m.code}-${screen}`, `${liveHead(t('live'))}
    <div class="live-status" role="status"><i id="liveDot"></i><span id="liveStatus"></span><b>${esc(m.code)}</b></div>
    <div id="liveStage">${mode === 'cards' && m.room.cards ? cardsSkeleton() : mode === 'guess' && g ? guessScreen(m) : lobbyRoom(m, ready)}</div>
    <div class="live-foot">${mode !== 'lobby' ? `<button class="link" data-act="liveMode" data-id="lobby">${esc(t('changeGame'))}</button>` : ''}
      <button class="link danger" data-act="liveLeave">${esc(t(m.slot === 'p0' ? 'closeRoom' : 'leaveRoom'))}</button></div>`);
  $('liveStatus').textContent = status;
  $('liveDot').className = ready && !away ? 'on' : '';
  if (mode === 'cards' && m.room.cards) cardsUpdate(m, fresh);
}

function liveLobby(m) {
  patch(`lobby-${state.lang}-${m.busy}-${m.error}-${m.invite}`, `${liveHead(t('live'))}
    ${m.error ? `<p class="notice" role="alert">${esc(m.error)}</p>` : ''}
    ${m.busy ? `<p class="waiting">${esc(t('connecting'))}</p>` : ''}
    <form data-form="liveJoin">
      <label for="liveName">${esc(t('yourName'))}</label><input id="liveName" name="name" maxlength="20" value="${esc(m.myName)}" placeholder="${esc(t('player'))}">
      <div class="row"><button type="button" class="btn gold" data-act="liveCreate" ${m.busy ? 'disabled' : ''}>${esc(t('liveCreate'))}</button></div>
      <p class="or">${esc(t('or'))}</p>
      <label for="liveCode">${esc(t('roomCode'))}</label>
      <div class="row"><input id="liveCode" name="code" class="code room-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(m.invite)}" required>
      <button class="btn ghost" ${m.busy ? 'disabled' : ''}>${esc(t('liveJoin'))}</button></div>
    </form>
    <p class="muted">${esc(t('livePrivacy'))}</p>`);
}

function lobbyRoom(m, ready) {
  const name = `<form data-form="liveName" class="group"><label for="liveName">${esc(t('yourName'))}</label>
    <div class="row"><input id="liveName" name="name" maxlength="20" value="${esc(m.myName)}"><button class="btn ghost">${esc(t('save'))}</button></div></form>`;
  if (!ready) {
    return `<p class="muted center-text">${esc(t('shareCode'))}</p><p class="big-code">${esc(m.code)}</p>
      <div class="row">${btn('liveCopy', t('copyLink'))}${btn('liveWhatsapp', t('whatsapp'), null, 'gold')}</div>${name}`;
  }
  const game = (id, icon, title, desc) => `<button class="mode" data-act="liveMode" data-id="${id}"><span class="mode-icon">${icon}</span><span><b>${esc(title)}</b><small>${esc(desc)}</small></span></button>`;
  return game('cards', '🃏', t('syncTitle'), t('syncDesc')) + game('guess', '💭', t('guessTitle'), t('guessDesc')) + name;
}

function cardsSkeleton() {
  return `<div class="chips" id="liveChips"></div>
    <div class="status"><p><span>${esc(t('turnOf'))}</span> <strong id="liveTurn"></strong></p><p class="score">♥ <strong id="liveScore"></strong></p></div>
    <div class="stage"><div class="card" id="liveCard" role="button" tabindex="0"><div class="card-inner">
      <div class="face front"><span class="badge" id="liveBadge"></span><p class="qtext" id="liveFront"></p><span class="hint">${esc(t('tapFlip'))}</span></div>
      <div class="face back"><span class="badge">${esc(t('deeper'))}</span><p class="qtext small" id="liveBack"></p><span class="hint">${esc(t('tapBack'))}</span></div>
    </div></div></div>
    <div class="controls"><button class="round" id="liveFav" data-act="liveLike" aria-label="${esc(t('fav'))}">♡</button>
      <button class="btn ghost" data-act="liveFlip">${esc(t('flip'))}</button><button class="btn gold" id="liveNextBtn" data-act="liveNext">${esc(t('next'))}</button></div>
    <button class="link center" data-act="liveSkip">${esc(t('skip'))}</button>`;
}
function cardsUpdate(m, fresh) {
  const c = m.room.cards;
  const base = DATA.CARDS.find((x) => x.id === c.cardId);
  const card = c.own || (base ? { cat: base.cat, ...base[state.lang] } : null);
  const cat = c.own && c.own.name ? c.own : findCat(card ? card.cat : 'mix');
  const el = $('liveCard');
  el.style.setProperty('--c', /^#[0-9a-f]{6}$/i.test(cat.color) ? cat.color : '#C5A059');
  const changed = el.dataset.seq !== String(c.seq);
  if (changed) { // carta nueva: sin animar el volteo de vuelta
    el.classList.remove('flipped', 'enter');
    void el.offsetWidth;
    if (!fresh) el.classList.add('enter');
    el.dataset.seq = c.seq;
  }
  el.classList.toggle('flipped', !!c.flipped);
  $('liveBadge').textContent = card ? `${cat.emoji} ${cat.name}` : '';
  $('liveFront').textContent = card ? card.text : t('empty');
  $('liveBack').textContent = card ? (card.back || t('noBack')) : '';
  $('liveTurn').textContent = m.nameOf(c.turn || 'p0');
  $('liveScore').textContent = c.score || 0;
  $('liveFav').textContent = c.liked ? '♥' : '♡';
  $('liveFav').setAttribute('aria-pressed', !!c.liked);
  const list = [{ id: 'mix', name: t('mix'), emoji: '🔀', color: '#C5A059' }, ...categories()];
  $('liveChips').innerHTML = list.map((x) => `<button data-act="liveCategory" data-id="${esc(x.id)}" class="${x.id === c.category ? 'on' : ''}" style="--c:${esc(x.color)}">${esc(x.emoji)} ${esc(x.name)}</button>`).join('');
}

function guessKey(m) {
  const g = m.room.guess, f = Live.flags(g.round), shown = m.reveals[`${g.game}-${g.round}`];
  const mine = m.pick.key === `${g.game}-${g.round}` ? m.pick : {};
  const loaded = Object.values(m.reveals).filter(Boolean).length;
  return `guess-${state.lang}-${g.game}-${g.round}-${!!f[m.slot]}-${!!shown}-${mine.me}-${mine.them}-${loaded}-${m.nameOf('p0')}-${m.nameOf('p1')}`;
}
function guessScreen(m) {
  const g = m.room.guess, score = Live.tally();
  if (g.round >= m.rounds) return results(m, score);
  const q = DATA.GUESS[g.order[g.round]][state.lang];
  const other = m.slot === 'p0' ? 'p1' : 'p0';
  const board = `<div class="board"><span>${esc(m.nameOf('p0'))} <b>${score.p0}</b></span><small>${esc(t('round'))} ${g.round + 1}/${m.rounds}</small><span><b>${score.p1}</b> ${esc(m.nameOf('p1'))}</span></div>`;
  const shown = m.reveals[`${g.game}-${g.round}`];
  if (shown) {
    const row = (who) => {
      const partner = who === 'p0' ? 'p1' : 'p0';
      const hit = shown[who].them === shown[partner].me;
      return `<div class="item reveal ${hit ? 'hit' : ''}"><p><b>${esc(m.nameOf(partner))}</b> ${esc(t('chose'))}: ${esc(q.o[shown[partner].me])}</p>
        <small>${esc(m.nameOf(who))} ${esc(t('guessed'))}: ${esc(q.o[shown[who].them])}</small><span>${hit ? '✓ +1' : '✕'}</span></div>`;
    };
    return `${board}<p class="question">${esc(q.q)}</p>${row(m.slot)}${row(other)}
      <div class="row">${btn('liveNextRound', t(g.round + 1 >= m.rounds ? 'seeResults' : 'nextRound'), null, 'gold')}</div>`;
  }
  const flags = Live.flags(g.round);
  const mine = m.pick.key === `${g.game}-${g.round}` ? m.pick : { me: null, them: null };
  if (flags[m.slot] || mine.them !== null) {
    return `${board}<p class="question">${esc(q.q)}</p><p class="waiting">${esc(t(flags[m.slot] && flags[other] ? 'revealing' : 'answered'))}</p>`;
  }
  const second = mine.me !== null;
  return `${board}<p class="step">${second ? '2' : '1'}/2 · ${esc(second ? `${t('whatThem')} ${m.nameOf(other)}?` : t('whatMe'))}</p>
    <p class="question">${esc(q.q)}</p>
    <div class="options">${q.o.map((o, i) => `<button data-act="${second ? 'livePickThem' : 'livePickMe'}" data-id="${i}">${esc(o)}</button>`).join('')}</div>
    ${second ? `<button class="link center" data-act="livePickBack">← ${esc(t('changeMine'))}</button>` : ''}`;
}
function results(m, score) {
  if (score.played < m.rounds) return `<p class="waiting">${esc(t('revealing'))}</p>`;
  const winner = score.p0 === score.p1 ? t('tie') : `${m.nameOf(score.p0 > score.p1 ? 'p0' : 'p1')} ${t('knowsBetter')}`;
  return `<section class="summary reveal"><h2>${esc(t('finalResults'))}</h2><p>${esc(winner)}</p>
    <p class="big">${Math.round(score.same / m.rounds * 100)}%</p><p>${esc(t('match'))}</p>
    <p class="muted">${esc(m.nameOf('p0'))}: ${score.p0}/${m.rounds} · ${esc(m.nameOf('p1'))}: ${score.p1}/${m.rounds}</p>
    ${btn('liveRematch', t('rematch'), null, 'gold')}${btn('liveShare', t('shareResult'))}</section>`;
}

/* ---------- Ruleta ---------- */
const wheelItems = (mode) => mode === 'prize' ? (state.prizes || t('prizes')) : [0, 1, 0, 1, 0, 1].map(playerName);
function roulette(mode, angle) {
  const tab = (id, label) => `<button data-act="wheelMode" data-id="${id}" class="${mode === id ? 'on' : ''}" aria-pressed="${mode === id}">${esc(label)}</button>`;
  openModal(t('roulette'), `<div class="segmented">${tab('who', t('who'))}${tab('prize', t('prizeTab'))}</div>
    <div class="wheel-box"><canvas id="wheel" width="560" height="560" aria-hidden="true"></canvas></div>
    <p class="result" id="wheelResult" role="status"></p>
    <div class="row">${btn('spin', t('spin'), null, 'gold')}</div>
    ${mode === 'prize' ? `<details><summary>${esc(t('editPrizes'))}</summary><form data-form="prizes">
      <label for="pz">${esc(t('onePerLine'))}</label><textarea id="pz" name="list" rows="8">${esc(wheelItems('prize').join('\n'))}</textarea>
      <div class="row"><button class="btn ghost">${esc(t('save'))}</button>${btn('restorePrizes', t('restore'))}</div></form></details>` : ''}`);
  drawWheel(wheelItems(mode), angle);
}
function drawWheel(items, angle) {
  const c = $('wheel'), ctx = c.getContext('2d'), r = c.width / 2, step = Math.PI * 2 / items.length;
  const fills = ['#C5A059', '#e07a8a', '#2b2b36'];
  items.forEach((label, i) => {
    const from = -Math.PI / 2 + i * step;
    let fill = fills[i % (items.length % 2 === 0 ? 2 : 3)];
    if (items.length % 2 && i === items.length - 1 && i % 3 === 0) fill = fills[1];
    ctx.beginPath();
    ctx.moveTo(r, r);
    ctx.arc(r, r, r - 6, from, from + step);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(from + step / 2);
    ctx.fillStyle = fill === fills[2] ? '#f3eee8' : '#141015';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.length > 15 ? label.slice(0, 14) + '…' : label, r - 28, 0);
    ctx.restore();
  });
  c.style.transition = 'none';
  c.style.transform = `rotate(${angle}deg)`;
  void c.offsetWidth;
  c.style.transition = '';
}

/* ---------- Avisos y efectos ---------- */
let toastTimer;
function toast(msg) {
  const el = $('toast');
  const home = $('modal').open ? $('modal') : document.body; // un modal tapa lo de fuera
  if (el.parentNode !== home) home.append(el);
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function hearts(from, n = 14) {
  const r = from.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const el = document.createElement('i');
    el.textContent = '♥';
    el.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top}px;font-size:${12 + Math.random() * 20}px;` +
      `color:${['#e07a8a', '#f09a8e', '#C5A059'][i % 3]};--dx:${(Math.random() - .5) * 240}px;` +
      `--dy:${-80 - Math.random() * 220}px;--r:${(Math.random() - .5) * 90}deg`;
    $('fx').append(el);
    setTimeout(() => el.remove(), 1300);
  }
}

/* ---------- Imagen para compartir (1080x1920) ---------- */
function wrap(ctx, text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width <= max) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {
      if (ctx.measureText(line + ch).width > max) { lines.push(line); line = ''; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}
function watermark() {
  if (CONFIG.shareUrl) return CONFIG.shareUrl;
  const { protocol, host, pathname } = location;
  if (!protocol.startsWith('http') || /^(localhost|127\.|192\.168\.)/.test(host)) return '';
  return (host + pathname).replace(/index\.html$/, '').replace(/\/$/, '');
}
function drawImage({ kicker, main, sub, color }) {
  const W = 1080, H = 1920, GOLD = '#C5A059';
  const SERIF = 'Georgia, "Times New Roman", serif', SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * .7);
  glow.addColorStop(0, '#271b25');
  glow.addColorStop(1, '#0b0b0e');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 56, W - 112, H - 112);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || GOLD;
  ctx.font = `600 44px ${SANS}`;
  wrap(ctx, kicker.toUpperCase(), 820).slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, 270 + i * 60));
  ctx.fillStyle = '#e07a8a';
  ctx.font = `64px ${SERIF}`;
  ctx.fillText('♥', W / 2, 440);

  let size = main.length < 12 ? 240 : 82;
  let lines;
  for (;;) {
    ctx.font = `${size}px ${SERIF}`;
    lines = wrap(ctx, main, 840);
    if (lines.length * size * 1.35 <= 900 || size <= 34) break;
    size -= 4;
  }
  ctx.fillStyle = '#f3eee8';
  const top = 980 - ((lines.length - 1) * size * 1.35) / 2;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + i * size * 1.35));
  if (sub) {
    ctx.fillStyle = '#a7a3ad';
    ctx.font = `42px ${SANS}`;
    wrap(ctx, sub, 820).slice(0, 3).forEach((l, i) => ctx.fillText(l, W / 2, 1500 + i * 58));
  }
  ctx.fillStyle = GOLD;
  ctx.font = `52px ${SERIF}`;
  ctx.fillText('Conexión', W / 2, 1735);
  const url = watermark();
  if (url) {
    ctx.fillStyle = '#a7a3ad';
    let s = 34;
    do { ctx.font = `${s}px ${SANS}`; s -= 2; } while (ctx.measureText(url).width > 880 && s > 16);
    ctx.fillText(url, W / 2, 1795);
  }
  return canvas;
}
function download(blob, name) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
async function shareImage(options) {
  try {
    const blob = await new Promise((resolve) => drawImage(options).toBlob(resolve, 'image/png'));
    const file = new File([blob], 'conexion.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    download(blob, 'conexion.png');
    toast(t('downloaded'));
  } catch { toast(t('shareFail')); }
}

window.UI = {
  $, t, cards, findCard, findCat, pool, playerName, wheelItems,
  status, home, card, night, timer, modes, create, plans,
  openModal, closeModal, paywall, note, legal, live, roulette, toast, hearts, shareImage, download
};
})();
