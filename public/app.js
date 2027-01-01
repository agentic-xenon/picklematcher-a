import { courtsInUse, generateRound, joinCredit, perCourt, signature, swapPlayers, tally } from './engine.js';
import { compare, decode, namesFromFile, namesFromPaste, sameName } from './group.js';
import { LANGUAGES, detect, frenchVoice, getLang, locale, setLang, t } from './i18n.js';

const KEY = 'picklematcher.design-a';
const MODES = ['doubles', 'singles'];
const SIZES = { normal: 1, large: 1.45, xl: 1.9 };
const MAX_PLAYERS = 80;
const MAX_COURTS = 20;
const SIGN_SECONDS = 20; // a sign left open gives the board back to the next person
const UNDO_SECONDS = 8;
const RESUME_HOURS = 12; // after that, a session is found under Past sessions
const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const sheet = $('#sheet'); // the organiser's controls
const sign = $('#sign'); // one player's answer, full screen
const live = $('#live');
const split = matchMedia('(min-width: 900px) and (min-height: 560px) and (orientation: landscape)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const canSpeak = 'speechSynthesis' in window;

// ---------- State ----------

const store = load();
setLang(store.lang ?? detect(navigator.language)); // `lang` is only saved once someone chooses
let swapping = null; // { first: id | null } while the organiser is swapping two players
let undo = null; // { label, run, fresh }. Labels and notices are functions, so they follow the language.
let undoTimer;
let signFor = null;
let signTimer;
let page = 'organise'; // what the sheet shows: organise | players | add | group | import
let inside = false; // the page was opened from Organise, so it goes back there
let notice = null; // () => result of the last group change, shown on the group page
let groupUndo = []; // { label, run, whole } for removals and replacements, newest last
let sheetOpen = false;
let order = []; // people in the sheet keep their places while names are typed
let flip = false; // animate the court tiles on the next render

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.draft && Array.isArray(saved.sessions)) return upgrade(saved);
  } catch { /* unreadable or blocked storage: start fresh */ }
  const fresh = { draft: { mode: 'doubles', courts: 2, players: [], pairs: [] }, sessions: [], version: 2, text: 'normal', view: 'names', autoRead: false, awake: false };
  for (let i = 0; i < 8; i++) addPlayer(fresh.draft);
  return fresh;
}
/**
 * The draft is the next session being set up. Its named players are the saved
 * group, and `active` is this week's tick. Guests are here for one session only.
 * Before version 2 the draft could mix names and numbers: keep both, as group and guests.
 */
function upgrade(saved) {
  if (saved.version) return saved;
  if (saved.draft.players.some((p) => p.name.trim())) for (const p of saved.draft.players) if (!p.name.trim()) p.guest = true;
  saved.version = 2;
  return saved;
}
const group = () => store.draft.players.filter((p) => !p.guest && p.name.trim());
const hasGroup = () => group().length > 0;

/** Add names that are not there yet. Returns how many were new and how many were known. */
function addToGroup(names) {
  const d = store.draft;
  if (!hasGroup()) Object.assign(d, { players: [], pairs: [] }); // numbered players make way for names
  const { fresh, known } = compare(d.players.map((p) => p.name), names);
  const room = MAX_PLAYERS - d.players.length;
  for (const name of fresh.slice(0, room)) addPlayer(d, { name });
  if (!d.players.length) useNumbers();
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear the list by itself
  return { added: Math.min(fresh.length, room), known, over: Math.max(0, fresh.length - room) };
}
function useNumbers() {
  Object.assign(store.draft, { players: [], pairs: [] });
  setCount(store.draft, 8);
}
/** The next session starts with everyone in the group ticked. */
function resetTicks() {
  if (!hasGroup()) return;
  const d = store.draft;
  d.players = d.players.filter((p) => !p.guest);
  for (const p of d.players) p.active = true;
  d.pairs = d.pairs.filter((pair) => pair.every((id) => d.players.some((p) => p.id === id)));
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    $('#warning').hidden = false;
  }
}

function addPlayer(owner, { name = '' } = {}) {
  // Ids are never reused, so a removed regular is not mistaken for a newer one.
  owner.lastId = Math.max(owner.lastId ?? 0, ...owner.players.map((p) => Number(p.id.slice(1)))) + 1;
  const player = { id: `p${owner.lastId}`, name, active: true, credit: 0 };
  owner.players.push(player);
  return player;
}
function dropPlayer(owner, id) {
  owner.players = owner.players.filter((p) => p.id !== id);
  owner.pairs = owner.pairs.filter((pair) => !pair.includes(id));
}
/** Only used while players are numbers. */
function setCount(owner, count) {
  while (owner.players.length < count) addPlayer(owner);
  while (owner.players.length > count) dropPlayer(owner, owner.players.at(-1).id);
}
const labels = (owner) => new Map(owner.players.map((p, i) => [p.id, p.name.trim() || t('playerNumber', { number: i + 1 })]));

const route = () => location.hash.slice(1).split('/');
const session = () => (route()[0] === 'session' ? store.sessions.find((s) => s.id === route()[1]) : undefined);
const owner = () => session() ?? store.draft;
const active = (s) => s.players.filter((p) => p.active);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const collators = Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, new Intl.Collator(l, { numeric: true, sensitivity: 'base' })]));
const byName = (a, b) => collators[getLang()].compare(a, b);
const alphabetical = (o) => {
  const names = labels(o);
  return o.players.map((p) => p.id).sort((a, b) => byName(names.get(a), names.get(b)));
};
const isLatest = (s) => s.view === s.rounds.length - 1;
const canPlay = (s) => courtsInUse(active(s).length, s.courts, s.mode) > 0;
const two = ([a, b]) => t('two', { a, b });

/** Where one person is in a round. Undefined if they are not in it at all. */
function place(s, id) {
  const round = s.rounds[s.view];
  const i = round.matches.findIndex((m) => m.teams.flat().includes(id));
  if (i >= 0) {
    const [mine, theirs] = [...round.matches[i].teams].sort((a, b) => b.includes(id) - a.includes(id));
    return { court: i + 1, partner: mine.filter((x) => x !== id), against: theirs };
  }
  if (round.resting.includes(id)) return { rest: true };
  if (isLatest(s) && s.players.find((p) => p.id === id)?.active) return { next: true };
}

// ---------- Views ----------

const PATHS = {
  back: 'M15 4l-8 8 8 8', next: 'M9 4l8 8-8 8', minus: 'M4 12h16', plus: 'M4 12h16M12 4v16', close: 'M5 5l14 14M19 5L5 19', tick: 'M4 12l6 6L20 6',
};
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
/** Court colours repeat after eight. The number is always there, so colour is never the only cue. */
const hue = (court) => `c${((court - 1) % 8) + 1}`;

const when = (s) => new Date(s.created).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const summary = (s) => [t(s.mode), t('playerCount', { n: s.players.length }), t('roundCount', { n: s.rounds.length })].join(', ');

const stepper = (id, what, value, max) => `
  <div class="count"><label for="${id}">${t(what)}</label>
    <div class="stepper">
      <button type="button" data-step="-1" data-for="${id}" aria-label="${t(what === 'courts' ? 'fewerCourts' : 'fewerPlayers')}">${icon('minus')}</button>
      <input id="${id}" data-count type="number" inputmode="numeric" min="${id === 'players' ? 0 : 1}" max="${max}" value="${value}">
      <button type="button" data-step="1" data-for="${id}" aria-label="${t(what === 'courts' ? 'moreCourts' : 'morePlayers')}">${icon('plus')}</button>
    </div></div>`;

/** Who plays and who rests, and whether every court gets used. */
function sums(d, each = '') {
  const n = active(d).length;
  const used = courtsInUse(n, d.courts, d.mode);
  const need = perCourt(d.mode);
  const resting = n - used * need;
  if (!used) return [t('needMore', { n: need - n }), ''];
  return [resting ? t(`somePlay${each}`, { playing: used * need, n: resting }) : t(`allPlay${each}`, { n }), used < d.courts ? t('courtsFilled', { n: used, courts: d.courts }) : ''];
}
/** The courts as the players will see them: lit if there are enough people, hollow if not. */
function plan(d) {
  const used = courtsInUse(active(d).length, d.courts, d.mode);
  const tiles = Array.from({ length: d.courts }, (_, i) => `<span class="tile ${i < used ? hue(i + 1) : 'off'}">${i + 1}</span>`).join('');
  const [main, extra] = sums(d, 'Each');
  return `<div class="tiles" aria-hidden="true">${tiles}</div><p><b>${main}.</b> ${extra}</p>`;
}

/** On the opening screen: one tap to the other language, named in that language. */
const otherLanguage = () => {
  const other = getLang() === 'fr' ? 'en' : 'fr';
  return `<button class="ghost" id="lang" data-act="lang" data-id="${other}" lang="${other}">${LANGUAGES[other]}</button>`;
};
const modes = (d) => `<fieldset class="seg" aria-label="${t('gameType')}">${MODES.map((k) => `<label><input type="radio" name="mode" value="${k}" ${d.mode === k ? 'checked' : ''}>${t(k)}</label>`).join('')}</fieldset>`;
function startBar() {
  const recent = store.sessions[0];
  const back = recent && Date.now() - recent.created < RESUME_HOURS * 36e5;
  return `<div class="foot" id="foot">${back ? `<button class="go quiet other" data-act="open" data-id="${recent.id}">${t('backToRound', { round: recent.view + 1 })}</button>` : ''}<button class="go" id="start" data-act="start">${t('startRound')}</button></div>`;
}
const setupView = () => (hasGroup() ? groupSetup(store.draft) : numberSetup(store.draft));

/** No group yet: start with numbers, or save the names once. */
function numberSetup(d) {
  return `<main class="setup">
    <header class="top"><h1>Picklematcher</h1>${otherLanguage()}${store.sessions.length ? `<button class="ghost" data-act="history">${t('pastSessions')}</button>` : ''}</header>
    <div class="form">
      ${modes(d)}
      ${stepper('courts', 'courts', d.courts, MAX_COURTS)}
      ${stepper('players', 'players', d.players.length, MAX_PLAYERS)}
      <div class="plan" id="plan" aria-live="polite"></div>
      <section class="offer"><h2>${t('samePeople')}</h2>
        <p>${t('saveOnce')}</p>
        <div class="ways"><button class="way" data-act="import">${t('pasteList')}</button><button class="way" data-act="file">${t('chooseFile')}</button><button class="way" data-act="group">${t('typeNames')}</button></div></section>
    </div>
    ${startBar()}
  </main>`;
}

/**
 * Saved group: the same A to Z board the players will read, with ticks where the
 * court numbers will be. Starting the round turns the ticks into courts.
 */
function groupSetup(d) {
  const names = labels(d);
  const byId = new Map(d.players.map((p) => [p.id, p]));
  const list = alphabetical(d);
  return `<main class="setup ready">
    <header class="top"><div class="tally" role="status"><h1 id="tally"></h1><p id="sums"></p></div>
      ${otherLanguage()}<button class="ghost organise" data-act="organise">${t('organise')}</button></header>
    <div class="prep">${modes(d)}${stepper('courts', 'courts', d.courts, MAX_COURTS)}</div>
    <div class="prep tools"><button class="way" data-act="tickall">${t('tickAll')}</button><button class="way" data-act="untickall">${t('untickAll')}</button><button class="way" data-act="add">${t('addPlayer')}</button></div>
    <div class="stage"><ul class="dir" data-n="${list.length}" aria-label="${t('whoIsHere')}">${list.map((id, i) => `<li><button class="person" role="checkbox" style="--i:${i}" data-act="tick" data-id="${id}">
      <span class="tile">${icon('tick')}</span><span class="who"><b data-fit>${esc(names.get(id))}</b>${byId.get(id).guest ? `<small>${t('today')}</small>` : ''}</span></button></li>`).join('')}</ul></div>
    ${startBar()}
  </main>`;
}

/** Refresh the setup numbers without rebuilding, so press-and-hold works and no name moves while ticking. */
function refreshSetup() {
  const d = store.draft;
  if (!$('.setup #start')) return;
  $('#courts').value = d.courts;
  $('#start').disabled = !canPlay(d);
  if ($('#plan')) {
    $('#players').value = d.players.length;
    $('#plan').innerHTML = plan(d);
    return;
  }
  const n = active(d).length;
  $('#tally').innerHTML = t('here', { n, shown: `<span id="here">${n}</span>` });
  const missing = d.players.length - n;
  $('#sums').textContent = missing ? t('missing', { n: missing, sums: sums(d)[0] }) : sums(d)[0];
  $('[data-act=tickall]').disabled = n === d.players.length;
  $('[data-act=untickall]').disabled = !n;
  for (const p of d.players) $(`.dir [data-id="${p.id}"]`).setAttribute('aria-checked', p.active);
}

function historyView() {
  return `<main class="setup">
    <header class="top"><h1>${t('pastSessions')}</h1><button class="ghost" data-act="home">${t('newSession')}</button></header>
    ${store.sessions.length
      ? `<ul class="history">${store.sessions.map((s) => `<li><button class="line" data-act="open" data-id="${s.id}"><span><b>${esc(when(s))}</b><small>${summary(s)}</small></span>${icon('next')}</button></li>`).join('')}</ul>
        <div class="form"><button class="line danger" data-act="clear"><b>${t('deleteAll')}</b></button></div>`
      : `<div class="form"><p>${t('noSessions')}</p></div>`}
  </main>`;
}

/** Everyone, A to Z. A name never moves between rounds, only the tile beside it changes. */
function directory(s, names) {
  const rows = alphabetical(s).map((id) => [id, place(s, id)]).filter(([, p]) => p);
  return `<ul class="dir" data-n="${rows.length}">${rows.map(([id, p], i) => {
    const name = esc(names.get(id));
    const who = p.court ? esc(names.get(p.partner[0] ?? p.against[0])) : '';
    const paired = p.partner?.length;
    const tile = p.court ?? t(p.rest ? 'rest' : 'next');
    const say = p.court ? t(paired ? 'sayWith' : 'sayAgainst', { name, court: p.court, other: who }) : t(p.rest ? 'sayResting' : 'sayNext', { name });
    return `<li><button class="person" style="--i:${i}" data-act="person" data-id="${id}" aria-label="${say}" ${chosen(id) ? 'aria-pressed="true"' : ''}>
      <span class="tile ${p.court ? hue(p.court) : 'off'}" data-fit="line">${tile}</span><span class="who"><b data-fit>${name}</b>${who ? `<small data-fit>${t(paired ? 'with' : 'against', { name: who })}</small>` : ''}</span></button></li>`;
  }).join('')}</ul>`;
}

/** Each court as an overhead sign: number first, the net between the two teams. */
function courtSigns(s, names) {
  const round = s.rounds[s.view];
  const person = (id) => `<button class="name" data-act="person" data-id="${id}" ${chosen(id) ? 'aria-pressed="true"' : ''}><b data-fit>${esc(names.get(id))}</b></button>`;
  return `<div class="courts"><ol data-n="${round.matches.length}" data-side="${round.matches[0].teams[0].length}">${round.matches.map((m, i) => `<li class="court ${hue(i + 1)}">
      <h2 aria-label="${t('courtNumber', { court: i + 1 })}">${i + 1}</h2><div class="teams">${m.teams.map((team) => `<div class="team">${team.map(person).join('')}</div>`).join('')}</div></li>`).join('')}</ol>
    ${round.resting.length ? `<section class="resting"><h2>${t('rest')}</h2><div>${round.resting.map(person).join('')}</div></section>` : ''}</div>`;
}
const chosen = (id) => swapping?.first === id || (signFor === id && split.matches);

function sessionView(s) {
  const names = labels(s);
  const latest = isLatest(s);
  const both = split.matches;
  // On a propped-up tablet the controls share the top bar, so the board gets the height.
  const bar = `<div class="foot" id="foot">${foot(s, names)}</div>`;
  return `<main class="round ${latest ? '' : 'old'} ${both ? 'both' : ''} ${flip && !calm.matches ? 'flip' : ''}">
    <header class="top"><h1>${t('roundNumber', { round: s.view + 1 })}${latest ? '' : ` <small>${t('finished')}</small>`}</h1>
      ${s.rounds.length > 1 ? `<nav aria-label="${t('rounds')}"><button class="ghost sq" data-act="prev" aria-label="${t('previousRound')}" ${s.view ? '' : 'disabled'}>${icon('back')}</button><button class="ghost sq" data-act="next" aria-label="${t('nextRound')}" ${latest ? 'disabled' : ''}>${icon('next')}</button></nav>` : ''}
      <button class="ghost organise" data-act="organise">${t('organise')}</button>${both ? bar : ''}</header>
    <div class="stage">${both || store.view === 'names' ? directory(s, names) : ''}${both || store.view === 'courts' ? courtSigns(s, names) : ''}</div>
    ${both ? '' : bar}
  </main>`;
}

function foot(s, names) {
  if (swapping) return `<p class="ask" role="status">${swapping.first ? t('swapWith', { name: esc(names.get(swapping.first)) }) : t('swapFirst')}</p><button class="go quiet" data-act="cancel">${t('cancel')}</button>`;
  const [other, label] = store.view === 'names' ? ['courts', t('byCourt')] : ['names', t('byName')];
  const seg = split.matches ? '' : `<button class="go quiet other" data-act="view" data-id="${other}">${label}</button>`;
  if (!isLatest(s)) return `${seg}<button class="go" data-act="latest">${t('goToRound', { round: s.rounds.length })}</button>`;
  if (undo?.fresh) return `${seg}<button class="go quiet" data-act="undo">${undo.label()}</button>`;
  if (!canPlay(s)) return `${seg}<p class="ask">${t('playersNeeded', { n: perCourt(s.mode) })}</p>`;
  return `${seg}<button class="go" data-act="new">${t('newRound')}</button>`;
}

/** One player's sign. The tile they tapped grows into this. */
function signView(s, id) {
  const names = labels(s);
  const p = place(s, id);
  const n = (x) => esc(names.get(x));
  sign.className = p.court ? (isLatest(s) ? hue(p.court) : 'past') : 'off';
  sign.setAttribute('aria-label', t(p.court ? 'signCourt' : p.rest ? 'signRest' : 'signNext', { name: names.get(id), court: p.court }));
  const others = p.rest ? s.rounds[s.view].resting.filter((x) => x !== id) : [];
  return `<div class="sign ${p.court ? '' : 'wide'}">
    <h2 class="me" data-fit>${n(id)}</h2>
    ${p.court ? `<p class="where"><span>${isLatest(s) ? '' : `${t('roundNumber', { round: s.view + 1 })}<br>`}${t('court')}</span><b data-fit="line">${p.court}</b></p>` : `<p class="where word"><b data-fit="words">${t(p.rest ? 'rest' : 'comingRound')}</b></p>`}
    <dl>${p.partner?.length ? `<div><dt>${t('withLabel')}</dt><dd data-fit>${n(p.partner[0])}</dd></div>` : ''}
      ${p.court ? `<div><dt>${t('againstLabel')}</dt><dd>${p.against.map((x) => `<span data-fit>${n(x)}</span>`).join('')}</dd></div>` : ''}
      ${others.length ? `<div><dt>${t('alsoResting')}</dt><dd class="many">${others.map(n).join(', ')}</dd></div>` : ''}
      ${p.next ? `<div><dt>${t('youJoin')}</dt></div>` : ''}</dl>
    <div class="signfoot"><button class="go" data-act="closesign">${t(!split.matches && store.view === 'names' ? 'allNames' : 'allCourts')}</button>
      ${isLatest(s) && !p.next ? `<button class="go quiet" data-act="swapfrom" data-id="${id}">${t('swap')}</button>` : ''}</div>
  </div>`;
}

const languages = () => `<div class="line sizes"><b>${t('language')}</b><div class="seg" role="group" aria-label="${t('language')}">${Object.entries(LANGUAGES).map(([k, v]) => `<button class="word" data-act="lang" data-id="${k}" lang="${k}" aria-pressed="${getLang() === k}">${v}</button>`).join('')}</div></div>`;
const textSize = () => `<div class="line sizes"><b>${t('textSize')}</b><div class="seg" role="group" aria-label="${t('textSize')}">${[['normal', 'textNormal'], ['large', 'textLarge'], ['xl', 'textXl']].map(([k, v]) => `<button data-act="text" data-id="${k}" aria-label="${t(v)}" aria-pressed="${store.text === k}">A</button>`).join('')}</div></div>`;
const sheetTop = (title, back = inside) => `<div class="top"><h2 id="sheet-title" tabindex="-1">${title}</h2><button class="ghost" data-act="${back ? 'organise' : 'close'}">${t(back ? 'back' : 'done')}</button></div>`;

/** Organise, before a session starts: everything about the saved group that is not needed weekly. */
function organiseSetupView() {
  return `${sheetTop(t('organise'), false)}
  <div class="form">
    <h3>${t('yourGroup')}</h3>
    <button class="line" data-act="group"><span><b>${t('editGroup')}</b><small>${[t('nameCount', { n: group().length }), store.draft.pairs.length && t('pairCount', { n: store.draft.pairs.length })].filter(Boolean).join(', ')}</small></span>${icon('next')}</button>
    <button class="line" data-act="import"><b>${t('importNames')}</b>${icon('next')}</button>
    <h3>${t('backUp')}</h3>
    <button class="line" data-act="copy"><b>${t('copyList')}</b></button>
    <button class="line" data-act="download"><b>${t('saveFile')}</b></button>
    <p class="note" id="done" role="status">${t('staysHere')}</p>
    <h3>${t('display')}</h3>
    ${languages()}
    ${textSize()}
    <h3>${t('sessions')}</h3>
    <button class="line" data-act="history"><b>${t('pastSessions')}</b>${icon('next')}</button>
  </div>`;
}

/** One person who is not in the list yet. */
function addView() {
  return `${sheetTop(t('addPlayer'), false)}
  <form class="form newcomer" data-form="new">
    <label for="new-name">${t('name')}</label><input class="field" id="new-name" name="name" maxlength="30" autocomplete="off" required>
    <p class="note" id="done" role="status">${t('keepHint')}</p>
    <button class="go" value="today">${t('justToday')}</button><button class="go line2" value="group">${t('keepInGroup')}</button>
  </form>`;
}

function importView() {
  const add = hasGroup();
  return `${sheetTop(t(add ? 'importNames' : 'saveYourGroup'))}
  <div class="form">
    <button class="way file" data-act="file">${t('chooseFile')}</button>
    <label for="paste">${t('orPaste')}</label>
    <textarea class="field" id="paste" placeholder="Ana&#10;Ben&#10;Carla" autocomplete="off" spellcheck="false"></textarea>
    <p class="note" id="found" role="status"></p>
    <button class="go" data-act="merge">${t(add ? 'addToGroup' : 'saveGroup')}</button>
    ${add ? `<button class="go line2" data-act="replace">${t('replaceGroup')}</button>` : ''}
  </div>`;
}
function refreshImport() {
  const { fresh, known } = compare(group().map((p) => p.name), namesFromPaste($('#paste').value));
  const total = fresh.length + known;
  $('#found').textContent = !total ? t('fileHint') : [t('found', { n: total }), known && t('foundKnown', { n: known })].filter(Boolean).join(' ');
  for (const act of ['merge', 'replace']) if ($(`[data-act=${act}]`)) $(`[data-act=${act}]`).disabled = !total;
}

function pairsView(o, free) {
  const names = labels(o);
  const options = (first) => `<option value="">${first}</option>${free.map((p) => `<option value="${p.id}">${esc(names.get(p.id))}</option>`).join('')}`;
  return o.mode === 'singles' ? '' : `<details id="d-pairs"><summary>${o.pairs.length ? t('fixedPairsCount', { n: o.pairs.length }) : t('fixedPairs')}</summary><p>${t(o.rounds ? 'pairsToday' : 'pairsWeekly')}</p>
      <ul class="pairs">${o.pairs.map((pair, i) => `<li><span>${two(pair.map((id) => esc(names.get(id))))}</span><button class="sq" data-act="unpair" data-id="${i}" aria-label="${t('separate', { a: esc(names.get(pair[0])), b: esc(names.get(pair[1])) })}">${icon('close')}</button></li>`).join('')}</ul>
      ${free.length > 1 ? `<form class="pick" data-form="pair"><select class="field" name="a" aria-label="${t('firstPlayer')}" required>${options(t('player'))}</select><select class="field" name="b" aria-label="${t('secondPlayer')}" required>${options(t('partner'))}</select><button class="go">${t('pair')}</button></form>` : ''}</details>`;
}
/** Two people with one name cannot tell which row is theirs. */
function sameNames(players) {
  const seen = players.map((p) => sameName(p.name)).filter(Boolean);
  const twice = players.find((p) => p.name.trim() && seen.filter((n) => n === sameName(p.name)).length > 1);
  return twice ? `<p class="note"><b>${t('sameName', { name: esc(twice.name.trim()) })}</b> ${t('sameNameHint')}</p>` : '';
}

/** The lasting list: rename, remove, pairs. */
function groupView() {
  const d = store.draft;
  const members = group();
  const names = labels(d);
  const paired = new Set(d.pairs.flat());
  const partner = (id) => d.mode !== 'singles' && d.pairs.find((pair) => pair.includes(id))?.find((x) => x !== id);
  const at = new Map(order.map((id, i) => [id, i]));
  members.sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1));
  return `${sheetTop(`${t('yourGroup')} <span id="size">${members.length || ''}</span>`)}
  ${notice || groupUndo.length ? `<div class="notice" role="status"><span>${esc((notice ?? groupUndo.at(-1).label)())}</span>${groupUndo.length ? `<button class="ghost" data-act="regroup">${t('undo')}</button>` : ''}</div>` : ''}
  <div class="form">
    <form class="addrow" data-form="member"><input class="field" name="name" placeholder="${t('addName')}" aria-label="${t('newName')}" maxlength="30" autocomplete="off" enterkeyhint="enter"><button class="go">${t('add')}</button></form>
    ${sameNames(members)}
    ${members.length ? pairsView(d, members.filter((p) => !paired.has(p.id))) : `<p class="note">${t('savedForNext')}</p>`}
    <ul class="people">${members.map((p) => {
      const label = esc(p.name.trim());
      return `<li><div><input class="field" data-name="${p.id}" value="${esc(p.name)}" aria-label="${t('nameFor', { name: label })}" maxlength="30" autocomplete="off" enterkeyhint="next">${partner(p.id) ? `<small>${t('with', { name: esc(names.get(partner(p.id))) })}</small>` : ''}</div>
        <button class="sq" data-act="remove" data-id="${p.id}" aria-label="${t('remove', { name: label })}">${icon('close')}</button></li>`;
    }).join('')}</ul>
    ${members.length ? `<button class="line danger" data-act="disband"><b>${t('deleteGroup')}</b></button>` : ''}
  </div>`;
}

function organiseView(s) {
  const latest = isLatest(s);
  const toggle = (key, label) => `<label class="line check"><b>${label}</b><input type="checkbox" data-pref="${key}" ${store[key] ? 'checked' : ''}></label>`;
  return `<div class="top"><h2 id="sheet-title" tabindex="-1">${t('organise')}</h2><button class="ghost" data-act="close">${t('done')}</button></div>
  <div class="form">
    <button class="line" data-act="players"><span><b>${t('players')}</b><small>${[t('hereCount', { n: active(s).length }), s.players.length > active(s).length && t('awayCount', { n: s.players.length - active(s).length })].filter(Boolean).join(', ')}</small></span>${icon('next')}</button>
    ${stepper('live-courts', 'courts', s.courts, MAX_COURTS)}
    <p class="note">${t(latest ? 'changesNow' : 'changesLater')}</p>
    ${latest ? `<h3>${t('roundNumber', { round: s.view + 1 })}</h3>
    ${undo ? `<button class="line" data-act="undo"><b>${undo.label()}</b></button>` : ''}
    <button class="line" data-act="swap"><b>${t('swapTwo')}</b></button>
    <button class="line" data-act="reshuffle" ${canPlay(s) ? '' : 'disabled'}><b>${t('reshuffle')}</b></button>` : `<h3>${t('roundNumber', { round: s.view + 1 })}</h3>`}
    ${canSpeak ? `<button class="line" data-act="speak"><b>${t('readAloud')}</b></button>` : ''}
    <h3>${t('display')}</h3>
    ${languages()}
    ${textSize()}
    ${'wakeLock' in navigator ? toggle('awake', t('screenOn')) : ''}
    ${canSpeak ? toggle('autoRead', t('autoRead')) : ''}
    <h3>${t('sessions')}</h3>
    <button class="line" data-act="home"><b>${t('newSession')}</b></button>
    <button class="line" data-act="history"><b>${t('pastSessions')}</b></button>
  </div>`;
}

/** Regulars who are not in this session's list, for example because they joined the group since. */
function absent(s) {
  const ids = new Set(s.players.map((p) => p.gid));
  const known = new Set(s.players.map((p) => sameName(p.name)));
  return group().filter((p) => !ids.has(p.id) && !known.has(sameName(p.name)));
}

/** Who is here, during a session. */
function playersView(s) {
  const names = labels(s);
  const { games } = tally(s.rounds);
  const paired = new Set(s.pairs.flat());
  const others = absent(s);
  const partner = (id) => s.mode !== 'singles' && s.pairs.find((pair) => pair.includes(id))?.find((x) => x !== id);
  return `${sheetTop(`${t('whoIsHere')} <span>${active(s).length}</span>`, true)}
  <div class="form">
    <form class="addrow ${hasGroup() ? 'two' : ''}" data-form="add"><input class="field" name="name" placeholder="${t('lateArrival')}" aria-label="${t('newPlayerName')}" maxlength="30" autocomplete="off">
      <button class="go" value="today">${t(hasGroup() ? 'justToday' : 'add')}</button>${hasGroup() ? `<button class="go line2" value="group">${t('keepInGroup')}</button>` : ''}</form>
    ${sameNames(s.players)}
    ${pairsView(s, s.players.filter((p) => !paired.has(p.id) && p.active))}
    ${!hasGroup() && s.players.filter((p) => p.name.trim()).length > 1 ? `<button class="line" data-act="keepnames"><span><b>${t('keepNames')}</b><small>${t('keepNamesHint')}</small></span></button>` : ''}
    <p class="note" id="how">${t('tickHint')}</p>
    <ul class="people">${order.map((id) => {
      const p = s.players.find((x) => x.id === id) ?? others.find((x) => `g${x.id}` === id);
      if (!p) return '';
      const here = names.has(id) && p.active;
      const label = esc(names.get(id) ?? p.name);
      const facts = [names.has(id) && t('gameCount', { n: games.get(id) ?? 0 }), partner(id) && t('with', { name: esc(names.get(partner(id))) })].filter(Boolean).join(', ');
      return `<li class="${here ? '' : 'away'}">
        <label class="tick"><input type="checkbox" id="here-${id}" data-here="${id}" aria-label="${t('isHere', { name: label })}" ${here ? 'checked' : ''}></label>
        <div>${names.has(id) ? `<input class="field" data-name="${id}" value="${esc(p.name)}" placeholder="${label}" aria-label="${t('nameFor', { name: label })}" maxlength="30" autocomplete="off" enterkeyhint="next">` : `<b class="field">${label}</b>`}${facts ? `<small>${facts}</small>` : ''}</div>
      </li>`;
    }).join('')}</ul>
  </div>`;
}

// ---------- Fitting the board to the screen ----------

/**
 * A public display should not need scrolling, so rows are sized from the space
 * there is: the fewest columns that keep names above the chosen minimum size.
 * Past that point the page scrolls instead of shrinking further.
 */
function fit() {
  const stage = $('.stage');
  // Moving to a name by keyboard or switch must not leave it behind the fixed bars.
  const bar = (sel) => ($(sel, app)?.offsetHeight ?? 0) + 4;
  document.documentElement.style.scrollPadding = `${bar('.top')}px 0 ${split.matches && stage && !$('.ready') ? 0 : bar('#foot')}px`;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  // Phones can enlarge text without telling the page. Measure it, so names grow by the same amount.
  const [plain, enlarged] = $('#probe').children;
  const boost = Math.min(2, Math.max(1, enlarged.offsetWidth / plain.offsetWidth || 1));
  document.documentElement.style.setProperty('--boost', boost);
  if (!stage) return shrink(app);
  const min = 1.25 * rem * boost * SIZES[store.text];
  const setup = Boolean($('.ready'));
  const used = [...document.querySelectorAll(setup ? '#app .top, .prep, #foot' : split.matches ? '#app .top' : '#app .top, #foot')].reduce((sum, el) => sum + el.offsetHeight, 0);
  const space = document.documentElement.clientHeight - used;
  const layout = (n, width, least, colMin, limit) => {
    const most = Math.max(1, Math.min(limit, Math.floor(width / colMin)));
    let cols = 1;
    while (cols < most && space / Math.ceil(n / cols) < least) cols++;
    return { cols, rows: Math.ceil(n / cols), width: width / cols };
  };

  const dir = $('.dir');
  if (dir) {
    const line = split.matches || setup ? 0 : 1.2 * rem * boost;
    const least = Math.max(setup ? 44 : 48, min * 1.22 + line + 7);
    const g = layout(Number(dir.dataset.n), dir.clientWidth, least, min * 7.1, 4);
    const h = Math.max(least, Math.min(space / g.rows, 128));
    const name = Math.max(min, Math.min((h - line) * 0.68, g.width / 6.6, 72));
    set(dir, { cols: g.cols, rows: g.rows, h: `${h}px`, name: `${name}px`, tile: `${Math.min(h, name * 1.9, g.width * 0.28)}px` });
  }
  const list = $('.courts ol');
  if (list) {
    const n = Number(list.dataset.n);
    const side = Number(list.dataset.side);
    const rest = $('.resting');
    set(list.parentElement, { rest: `${Math.min(min * 1.15, 40)}px` });
    const room = space - (rest?.offsetHeight ?? 0);
    const width = list.clientWidth;
    const least = Math.max(side * 44, 64) + 12;
    let cols = 1;
    const most = Math.max(1, Math.floor(width / (min * 17)));
    while (cols < most && room / Math.ceil(n / cols) < least) cols++;
    const rows = Math.ceil(n / cols);
    const h = Math.max(least, Math.min((room - 3 * rows) / rows, 360)); // 3px between signs
    const num = Math.min(h * 0.95, (width / cols) * 0.26);
    const body = width / cols - num * (n > 9 ? 1.3 : 0.9);
    // Teams go side by side, or one above the other when that gives bigger names.
    const beside = Math.min((h / side) * 0.68, body / 2 / 4.6, 88);
    const above = Math.min((h / side / 2) * 0.68, body / 4.6, 88);
    const stack = body / 2 < min * 4.4 || above > beside * 1.15;
    const name = Math.max(min, stack ? above : beside);
    set(list, { cols, rows, h: `${h}px`, num: `${num}px`, name: `${name}px`, team: `${stack ? body : 0}px` });
  }
  shrink(app);
}
const set = (el, vars) => Object.entries(vars).forEach(([k, v]) => el.style.setProperty(`--${k}`, v));

/** Long names get narrower before they get smaller, and wrap before they get tiny. */
function shrink(root) {
  const els = [...root.querySelectorAll('[data-fit]')];
  for (const el of els) el.removeAttribute('style');
  root.classList.add('fitting');
  const tight = (list) => list.map((el) => [el, el.clientWidth / el.scrollWidth]).filter(([el]) => el.scrollWidth > el.clientWidth + (el.dataset.fit === 'line' ? 0 : 1));
  const long = tight(els).map(([el]) => el);
  for (const el of long) el.style.fontStretch = '62%';
  const still = tight(long).map(([el, ratio]) => [el, ratio, parseFloat(getComputedStyle(el).fontSize)]);
  for (const [el, ratio, size] of still) {
    if (el.dataset.fit === 'line') { // a court number never wraps
      el.style.fontSize = `${size * ratio * 0.96}px`;
      continue;
    }
    el.style.fontSize = `${size * Math.max(ratio * 0.98, 0.72)}px`;
    if (ratio < 0.72) el.style.whiteSpace = 'normal';
  }
  // Wrap between words, or after a hyphen. Cut a word only when it would have to get tiny.
  for (const [el, ratio] of tight(long)) if (el.style.whiteSpace && ratio < 0.6 && !el.dataset.fit) el.style.overflowWrap = 'anywhere';
  // Padding does not shrink with the text, so one pass can stop a few pixels short.
  for (let pass = 0; pass < 4; pass++) {
    for (const [el, ratio] of tight(long)) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * ratio * 0.98}px`;
  }
  root.classList.remove('fitting');
}

// ---------- Rendering ----------

/** Rebuild a container but keep keyboard focus and open sections. */
function paint(root, html) {
  const el = root.contains(document.activeElement) ? document.activeElement : null;
  const { act, id } = el?.dataset ?? {};
  const sel = el?.id ? `#${el.id}` : act ? `[data-act="${act}"]${id ? `[data-id="${id}"]` : ''}` : null;
  const open = [...root.querySelectorAll('details[open]')].map((d) => d.id);
  root.innerHTML = html;
  for (const d of open) $(`#${d}`, root)?.setAttribute('open', '');
  if (sel) $(sel, root)?.focus({ preventScroll: true });
}
function render() {
  document.documentElement.dataset.text = store.text;
  localise();
  const s = session();
  if (s) paint(app, sessionView(s));
  else if (route()[0] === 'history') paint(app, historyView());
  else {
    paint(app, setupView());
    refreshSetup();
  }
  document.body.classList.toggle('board', Boolean(s));
  flip = false;
  fit();
  stayAwake();
}
/** The parts of the page that are not redrawn with each screen. */
function localise() {
  document.documentElement.lang = getLang();
  $('#warning').textContent = t('notSaving');
  $('#file').setAttribute('aria-label', t('fileLabel'));
  $('meta[name=description]').content = t('description');
  const manifest = getLang() === 'fr' ? 'manifest.fr.webmanifest' : 'manifest.webmanifest';
  const link = $('link[rel=manifest]');
  if (link.getAttribute('href') !== manifest) link.setAttribute('href', manifest);
}
function renderSheet() {
  const s = session();
  const views = { players: () => playersView(s), organise: () => (s ? organiseView(s) : organiseSetupView()), add: addView, group: groupView, import: importView };
  paint(sheet, views[page]());
  if (page === 'import') refreshImport();
}
function showSheet(next) {
  inside = sheetOpen && next !== 'organise' && (page === 'organise' || inside);
  page = next;
  if (next !== 'group') notice = null;
  if (next === 'group') order = alphabetical(store.draft);
  if (next === 'players') {
    // Late regulars are the usual reason to come here, so whoever is missing is on top.
    const s = session();
    const all = [...s.players.map((p) => ({ ...p, away: !p.active })), ...absent(s).map((p) => ({ ...p, id: `g${p.id}`, away: true }))];
    const names = labels(s);
    const name = (p) => names.get(p.id) ?? p.name;
    order = all.sort((a, b) => b.away - a.away || byName(name(a), name(b))).map((p) => p.id);
  }
  closeSign();
  renderSheet();
  if (!sheet.open) sheet.showModal();
  sheetOpen = true;
  sheet.scrollTop = 0;
  $('#sheet-title').focus();
}
/** The close event arrives late, so callers that redraw the board themselves use this first. */
function closeSheet() {
  sheetOpen = false;
  if (sheet.open) sheet.close();
}
const announce = (text) => { live.textContent = text; };

function openSign(id) {
  const s = session();
  if (!place(s, id)) return;
  const from = $(`.stage [data-id="${id}"]`);
  const box = ($('.tile', from) ?? from.closest('.court') ?? from).getBoundingClientRect();
  signFor = id;
  sign.innerHTML = signView(s, id);
  if (split.matches) {
    // Propped up: the sign takes the courts' side and the name list stays usable.
    mark(id);
    const { left, top, width, height } = $('.courts').getBoundingClientRect();
    set(sign, { left: `${left}px`, top: `${Math.max(top, $('.top').offsetHeight)}px`, w: `${width}px`, h: `${Math.min(height, innerHeight - $('.top').offsetHeight)}px` });
    if (!sign.open) sign.show();
  } else if (!sign.open) sign.showModal();
  shrink(sign);
  $('[data-act=closesign]').focus({ preventScroll: true });
  if (!calm.matches) {
    const r = sign.getBoundingClientRect();
    const inset = [box.top - r.top, r.right - box.right, r.bottom - box.bottom, box.left - r.left].map((v) => `${Math.max(0, v)}px`).join(' ');
    sign.animate([{ clipPath: `inset(${inset})` }, { clipPath: 'inset(0)' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  clearTimeout(signTimer);
  signTimer = setTimeout(closeSign, SIGN_SECONDS * 1000);
}
function closeSign() {
  clearTimeout(signTimer);
  const id = signFor;
  signFor = null;
  if (sign.open) sign.close();
  if (!id) return;
  mark(null);
  if (!sheetOpen) $(`.stage [data-id="${id}"]`)?.focus({ preventScroll: true });
}
/** Show which name the open sign belongs to, without redrawing the board. */
function mark(id) {
  for (const el of document.querySelectorAll('.stage [data-act=person]')) {
    if (el.dataset.id === id) el.setAttribute('aria-pressed', 'true');
    else el.removeAttribute('aria-pressed');
  }
}
sign.addEventListener('close', closeSign); // Escape or the back gesture

let lock = null;
async function stayAwake() {
  const want = store.awake && session() && document.visibilityState === 'visible';
  try {
    if (want && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
    else if (!want && lock) {
      const old = lock;
      lock = null;
      await old.release();
    }
  } catch { /* refused, for example on low battery */ }
}

// ---------- Actions ----------

function speak(s) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const names = labels(s);
  const say = (id) => names.get(id);
  const round = s.rounds[s.view];
  const lines = round.matches.map((m, i) => {
    const [a, b, c, d] = m.teams.flat().map(say);
    return t(d ? 'spokenDoubles' : 'spokenSingles', { court: i + 1, a, b, c, d });
  });
  if (round.resting.length) lines.push(t('spokenResting', { names: round.resting.map(say).join(', ') }));
  const french = getLang() === 'fr';
  const voice = french && frenchVoice(synth.getVoices());
  synth.cancel();
  // One utterance per line: some browsers cut long ones short.
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line);
    u.lang = french ? voice?.lang.replace('_', '-') ?? 'fr-CA' : 'en-US';
    if (voice) u.voice = voice;
    u.rate = 0.95;
    synth.speak(u);
  }
}

function makeRound(s, rounds, previous) {
  const args = { players: active(s), courts: s.courts, mode: s.mode, pairs: s.pairs, rounds };
  let round = generateRound(args);
  for (let i = 0; previous && i < 8 && signature(round) === signature(previous); i++) round = generateRound(args);
  return round;
}

/** Apply a change to the current round, with undo. For a few seconds undo takes the New round button's place. */
function changeRounds(s, label, change) {
  const before = { rounds: s.rounds, view: s.view };
  closeSign();
  change();
  swapping = null;
  flip = true;
  undo = {
    label,
    at: Date.now(),
    fresh: true,
    run() {
      Object.assign(s, before);
      flip = true;
      commit();
    },
  };
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    if (!undo) return;
    undo.fresh = false;
    if (session() === s && !swapping) refreshFoot(s);
  }, UNDO_SECONDS * 1000);
  commit();
}
/** Replace only the bottom bar, so a player reading the board sees nothing move. */
function refreshFoot(s) {
  paint($('#foot'), foot(s, labels(s)));
}
function forgetUndo() {
  clearTimeout(undoTimer);
  undo = null;
}
function commit() {
  save();
  render();
}

const actions = {
  start() {
    const d = store.draft;
    if (!canPlay(d)) return;
    const s = { ...structuredClone(d), id: Date.now().toString(36), created: Date.now(), rounds: [], view: 0 };
    if (hasGroup()) for (const p of s.players) if (!p.guest) p.gid = p.id;
    s.rounds = [makeRound(s, [])];
    store.sessions.unshift(s);
    resetTicks();
    store.sessions.length = Math.min(store.sessions.length, 50);
    save();
    flip = true;
    location.hash = `session/${s.id}`;
    if (store.autoRead) speak(s);
  },
  open(id) { location.hash = `session/${id}`; },
  history() { location.hash = 'history'; },
  home() { location.hash = ''; },
  clear() {
    if (!confirm(t('confirmDeleteAll'))) return;
    localStorage.removeItem(KEY);
    Object.assign(store, load());
    if (store.lang) save(); // the language is a setting, not data to delete
    location.hash = '';
  },

  new() {
    const s = session();
    const round = s.rounds.length + 1;
    changeRounds(s, () => t('undoRound', { round }), () => {
      s.rounds = [...s.rounds, makeRound(s, s.rounds)];
      s.view = s.rounds.length - 1;
    });
    announce(t('roundReady', { round }));
    scrollTo(0, 0);
    if (store.autoRead) speak(s);
  },
  reshuffle() {
    const s = session();
    closeSheet();
    changeRounds(s, () => t('undoReshuffle'), () => {
      const past = s.rounds.slice(0, -1);
      s.rounds = [...past, makeRound(s, past, s.rounds.at(-1))];
    });
    announce(t('reshuffled'));
    if (store.autoRead) speak(s);
  },
  prev() { goTo(session().view - 1); },
  next() { goTo(session().view + 1); },
  latest() { goTo(session().rounds.length - 1); },
  view(id) {
    store.view = id;
    commit();
    scrollTo(0, 0);
  },
  speak() {
    if (speechSynthesis.speaking) speechSynthesis.cancel();
    else speak(session());
  },
  text(size) {
    store.text = size;
    commit();
    renderSheet();
  },

  /** Redraw in the other language. Nothing else changes: the session, ticks, names and a swap in progress stay. */
  lang(id) {
    store.lang = id;
    setLang(id);
    announce('');
    if (canSpeak) speechSynthesis.cancel();
    commit();
    if (sheetOpen) renderSheet();
  },

  person(id) {
    if (!swapping) return openSign(id);
    const s = session();
    if (place(s, id)?.next) return announce(t('cannotSwap'));
    if (!swapping.first || swapping.first === id) {
      swapping.first = swapping.first ? null : id;
      return render();
    }
    const other = swapping.first;
    const names = labels(s);
    changeRounds(s, () => t('undoSwap'), () => {
      s.rounds = [...s.rounds.slice(0, -1), swapPlayers(s.rounds.at(-1), other, id)];
    });
    announce(t('swapped', { a: names.get(other), b: names.get(id) }));
  },
  closesign() { closeSign(); },
  swap() {
    swapping = { first: null };
    closeSheet();
    render();
  },
  swapfrom(id) {
    swapping = { first: id };
    closeSign();
    render();
  },
  cancel() {
    swapping = null;
    render();
  },
  undo() {
    // The button appears where New round was: ignore the second half of a double tap.
    if (!undo || Date.now() - undo.at < 600) return;
    const { run } = undo;
    forgetUndo();
    closeSheet();
    run();
    announce(t('undone'));
  },

  organise() { showSheet('organise'); },
  players() { showSheet('players'); },
  close() {
    closeSheet();
    render();
  },

  // The saved group
  tick(id) {
    const p = store.draft.players.find((x) => x.id === id);
    p.active = !p.active;
    save();
    refreshSetup();
  },
  tickall() { tickEveryone(true); },
  untickall() { tickEveryone(false); },
  add() {
    showSheet('add');
    $('#new-name').focus();
  },
  group() {
    showSheet('group');
    if (!hasGroup()) $('[data-form=member] input').focus();
  },
  import() { showSheet('import'); },
  file() { $('#file').click(); },
  merge() {
    const first = !hasGroup();
    const { added, known, over } = addToGroup(namesFromPaste($('#paste').value));
    groupUndo = groupUndo.filter((u) => !u.whole);
    save();
    if (first) return actions.close(); // straight to the ticks
    showSheet('group');
    notice = () => {
      const result = t(known ? 'addedKnown' : 'added', { n: added, known });
      return over ? t('noRoom', { result, over }) : result;
    };
    renderSheet();
  },
  replace() {
    const d = store.draft;
    const before = structuredClone({ players: d.players, pairs: d.pairs });
    const { fresh } = compare([], namesFromPaste($('#paste').value));
    const old = new Map(group().map((p) => [sameName(p.name), p]));
    const guests = d.players.filter((p) => p.guest);
    d.players = guests;
    // People in both lists keep their tick and their fixed pair.
    for (const name of fresh.slice(0, MAX_PLAYERS - guests.length)) {
      const kept = old.get(sameName(name));
      if (kept) d.players.push({ ...kept, name });
      else addPlayer(d, { name });
    }
    d.pairs = d.pairs.filter((pair) => pair.every((id) => d.players.some((p) => p.id === id)));
    groupUndo = [{ label: () => t('groupReplaced'), whole: true, run: () => Object.assign(d, before) }];
    save();
    showSheet('group');
    notice = () => t('groupReplaced');
    renderSheet();
  },
  remove(id) {
    const d = store.draft;
    const player = d.players.find((p) => p.id === id);
    const pair = d.pairs.find((x) => x.includes(id));
    dropPlayer(d, id);
    if (!hasGroup()) useNumbers();
    groupUndo.push({ label: () => t('removed', { name: player.name.trim() }), run() {
      if (!hasGroup()) Object.assign(d, { players: [], pairs: [] });
      d.players.push(player);
      const free = pair?.every((x) => d.players.some((p) => p.id === x) && !d.pairs.flat().includes(x));
      if (free) d.pairs.push(pair);
    } });
    notice = null;
    save();
    renderSheet();
    $('[data-act=regroup]').focus({ preventScroll: true });
  },
  regroup() {
    groupUndo.pop()?.run();
    notice = groupUndo.length ? null : () => t('undone');
    save();
    renderSheet();
  },
  disband() {
    if (!confirm(t('confirmDeleteGroup'))) return;
    groupUndo = [];
    useNumbers();
    save();
    actions.close();
  },
  keepnames() {
    addToGroup(session().players.map((p) => p.name).filter((n) => n.trim()));
    // The people here are the group now, so they are not listed twice.
    for (const p of session().players) p.gid = group().find((m) => sameName(m.name) === sameName(p.name))?.id;
    save();
    renderSheet();
    announce(t('groupSaved'));
  },
  async copy() {
    const ok = await copyText(groupText());
    if ($('#done')) $('#done').textContent = ok ? t('copied', { n: group().length }) : t('copyBlocked');
  },
  download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([groupText()], { type: 'text/plain;charset=utf-8' }));
    a.download = t('fileName');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    $('#done').textContent = t('fileSaved', { file: a.download });
  },
  unpair(i) {
    owner().pairs.splice(Number(i), 1);
    save();
    renderSheet();
  },
};

const groupText = () => {
  const names = group().map((p) => p.name.trim()).sort(byName);
  return `${names.join('\n')}\n`;
};
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { // older browsers, or no permission
    const box = Object.assign(document.createElement('textarea'), { value: text });
    sheet.append(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  }
}
function tickEveryone(here) {
  for (const p of store.draft.players) p.active = here;
  save();
  refreshSetup();
}

/**
 * Add one person by name to the session or to today's setup. Someone already
 * listed is ticked instead of being added twice. Returns a message if nothing changed.
 */
function addPerson(o, name, keep) {
  const k = sameName(name);
  if (!k) return t('typeFirst');
  const listed = o.players.find((p) => sameName(p.name) === k);
  if (listed?.active) return t('alreadyHere', { name: listed.name.trim() });
  if (!listed && o.players.length >= MAX_PLAYERS) return t('listFull', { max: MAX_PLAYERS });
  const others = active(o);
  const p = listed ?? addPlayer(o, { name });
  if (!o.rounds) {
    if (!listed && !keep) p.guest = true;
    if (listed && keep) delete p.guest;
  } else {
    if (keep && hasGroup()) addToGroup([name]);
    const member = group().find((m) => sameName(m.name) === k);
    if (member) p.gid = member.id;
    p.credit = joinCredit(p, others, o.rounds);
    order = [p.id, ...order.filter((x) => x !== p.id && x !== `g${member?.id}`)]; // on top, so it is clear the name went in
  }
  p.active = true;
  save();
}

function setHere(id, here) {
  const o = session();
  let p = o.players.find((x) => x.id === id);
  if (!p) { // a regular who was not in this session's list
    const member = group().find((m) => `g${m.id}` === id);
    const others = active(o);
    p = addPlayer(o, { name: member.name });
    p.gid = member.id;
    p.credit = joinCredit(p, others, o.rounds);
    order = order.map((x) => (x === id ? p.id : x));
    save();
    renderSheet();
    return $(`#here-${p.id}`).focus();
  }
  if (here) p.credit = joinCredit(p, active(o), o.rounds);
  p.active = here;
  save();
  renderSheet();
}

function goTo(view) {
  const s = session();
  s.view = Math.min(s.rounds.length - 1, Math.max(0, view));
  swapping = null;
  forgetUndo();
  commit();
}

function setNumber(id, raw) {
  const max = id.endsWith('courts') ? MAX_COURTS : MAX_PLAYERS;
  const min = id.endsWith('courts') ? 1 : 0;
  const n = Math.min(max, Math.max(min, Math.round(Number(raw)) || 0));
  if (id === 'live-courts') {
    session().courts = n;
    $('#live-courts').value = n;
  } else if (id === 'courts') store.draft.courts = n;
  else setCount(store.draft, n);
  save();
  refreshSetup();
}

// ---------- Events ----------

document.addEventListener('click', (e) => {
  if (e.target === sheet) return actions.close(); // tap outside the sheet
  const btn = e.target.closest('[data-act]');
  if (btn) actions[btn.dataset.act](btn.dataset.id);
  else if (e.target.closest('#sign')) closeSign(); // anywhere on the sign goes back
});

// Steppers: tap for one, hold to run.
let hold;
let held = false;
const step = (btn) => setNumber(btn.dataset.for, Number($(`#${btn.dataset.for}`).value) + Number(btn.dataset.step));
const release = () => clearTimeout(hold);
document.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('[data-step]');
  held = false;
  if (!btn || e.button) return;
  const run = () => {
    held = true;
    step(btn);
    hold = setTimeout(run, 90);
  };
  hold = setTimeout(run, 400);
});
for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, release);
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-step]');
  if (btn && !held) step(btn);
  held = false;
});
document.addEventListener('contextmenu', (e) => e.target.closest('[data-step]') && e.preventDefault());

let nameBefore = '';
async function readFile(input) {
  const [file] = input.files;
  if (!file) return;
  const names = namesFromFile(decode(await file.arrayBuffer()));
  input.value = ''; // so the same file can be chosen again
  if (page !== 'import' || !sheetOpen) showSheet('import');
  $('#paste').value = names.join('\n'); // shown before it is saved
  refreshImport();
  if (!names.length) $('#found').textContent = t('noNames');
}
document.addEventListener('focusin', (e) => {
  if (e.target.dataset.name) nameBefore = e.target.value;
});
document.addEventListener('focusin', (e) => e.target.matches('[data-count]') && e.target.select());
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.matches('[data-count]')) setNumber(el.id, el.value);
  else if (el.name === 'mode') {
    store.draft.mode = el.value;
    commit();
    $(`input[value="${el.value}"]`).focus();
  } else if (el.id === 'file') readFile(el);
  else if (el.dataset.name && !session() && !el.value.trim()) {
    // A saved name cannot be blank: remove is a separate, undoable step.
    el.value = nameBefore;
    owner().players.find((p) => p.id === el.dataset.name).name = nameBefore;
    save();
  } else if (el.dataset.here) setHere(el.dataset.here, el.checked);
  else if (el.dataset.pref) {
    store[el.dataset.pref] = el.checked;
    save();
    stayAwake();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'paste') return refreshImport();
  const id = e.target.dataset.name;
  if (!id) return;
  owner().players.find((p) => p.id === id).name = e.target.value;
  save();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sign.open) return closeSign();
  if (e.key !== 'Enter') return;
  if (e.target.matches('[data-count]')) e.target.blur();
  if (e.target.dataset.name) (e.target.closest('li').nextElementSibling?.querySelector('input') ?? $('.addrow input')).focus();
});
// The browser words these in its own language, which may not be the one chosen here.
document.addEventListener('invalid', (e) => e.target.setCustomValidity(t(e.target.matches('select') ? 'chooseOne' : 'fillIn')), true);
for (const type of ['input', 'change']) document.addEventListener(type, (e) => e.target.setCustomValidity?.(''), true);
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const o = owner();
  const data = new FormData(e.target);
  const { form } = e.target.dataset;
  const name = (data.get('name') ?? '').trim();
  const keep = e.submitter?.value === 'group';
  if (form === 'new') {
    const problem = addPerson(o, name, keep);
    if (problem) {
      $('#done').textContent = problem;
      return $('#new-name').focus();
    }
    actions.close();
    announce(t('personAdded', { name }));
    $('[data-act=add]').focus({ preventScroll: true });
  } else if (form === 'member') {
    if (!name) return;
    const { added, over } = addToGroup([name]);
    if (added) order.unshift(o.players.at(-1).id);
    if (added) groupUndo = groupUndo.filter((u) => !u.whole);
    const listed = o.players.find((p) => sameName(p.name) === sameName(name));
    if (!added && listed?.guest) { // here just for today until now
      delete listed.guest;
      notice = null;
    } else notice = added ? null : () => (over ? t('listFullNotice', { max: MAX_PLAYERS }) : t('alreadyInGroup', { name }));
    save();
    renderSheet();
    $('.addrow input').focus();
  } else if (form === 'add') {
    // In a session without names, a blank name adds another numbered player.
    let problem;
    if (name || hasGroup()) problem = addPerson(o, name, keep);
    else if (o.players.length < MAX_PLAYERS) {
      const others = active(o);
      const p = addPlayer(o);
      p.credit = joinCredit(p, others, o.rounds);
      order.unshift(p.id);
      save();
    }
    renderSheet();
    if (problem) $('#how').textContent = problem;
    $('.addrow input').focus();
  } else {
    const [a, b] = [data.get('a'), data.get('b')];
    if (a === b) return;
    o.pairs.push([a, b]);
    save();
    renderSheet();
  }
});

sheet.addEventListener('close', () => { // Escape or the back gesture
  if (!sheetOpen) return;
  sheetOpen = false;
  render();
});
let resizing;
addEventListener('resize', () => {
  cancelAnimationFrame(resizing);
  resizing = requestAnimationFrame(() => {
    if (sign.open) shrink(sign);
    fit();
  });
});
split.addEventListener('change', () => {
  closeSign();
  render();
});
document.fonts?.addEventListener('loadingdone', () => {
  fit();
  if (sign.open) shrink(sign);
});
document.addEventListener('visibilitychange', stayAwake);
addEventListener('hashchange', () => {
  swapping = null;
  forgetUndo();
  groupUndo = [];
  if (canSpeak) speechSynthesis.cancel();
  closeSign();
  closeSheet();
  render();
  scrollTo(0, 0);
});

render();
if (canSpeak) speechSynthesis.getVoices(); // the list arrives late, so ask before it is needed
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
