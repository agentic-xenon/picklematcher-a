// English and French: the word list, the switch, and everything that has to survive it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { close, open } from '../testing/chrome.js';
import { findWords, foreign } from '../testing/checks.js';
import { namesFromFile } from '../public/group.js';
import { TEXT, detect, frenchVoice, translate } from '../public/i18n.js';

const KEY = 'picklematcher.design-a';
const NAMES = ['Zoé', 'Étienne', 'Fabien', 'Élodie', 'Daniel', 'Marie-Ève', 'Jean-François', 'Geneviève', 'Ana', 'Eric'];
const SORTED = ['Ana', 'Daniel', 'Élodie', 'Eric', 'Étienne', 'Fabien', 'Geneviève', 'Jean-François', 'Marie-Ève', 'Zoé'];
const forms = (entry) => (typeof entry === 'string' ? [entry] : Object.values(entry));

test('every text exists in both languages, with the same values in it', () => {
  const holes = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
  for (const [key, entry] of Object.entries(TEXT)) {
    assert.deepEqual(Object.keys(entry).sort(), ['en', 'fr'], key);
    const all = [...forms(entry.en), ...forms(entry.fr)];
    for (const text of all) {
      assert.ok(text.trim(), key);
      assert.deepEqual(holes(text), holes(all[0]), key);
      assert.doesNotMatch(text, /—/, `${key} has no em dash`);
    }
    for (const lang of ['en', 'fr']) if (typeof entry[lang] !== 'string') assert.deepEqual(Object.keys(entry[lang]), ['one', 'other'], key);
    for (const text of forms(entry.fr)) {
      assert.doesNotMatch(text, /\s[?!;]/, `${key}: no space before ? ! ; in Quebec`);
      assert.doesNotMatch(text, /[^\u00a0]:/, `${key}: non-breaking space before a colon`);
    }
  }
  const words = (key) => TEXT[key].fr.toLowerCase();
  for (const key of ['undo', 'undoRound', 'undoSwap', 'undoReshuffle', 'undone']) assert.ok(!words(key).includes(words('cancel')), key);
});

test('plurals: French counts 0 as one, English does not', () => {
  const say = (lang, key) => [0, 1, 2].map((n) => translate(lang, key, { n }));
  assert.deepEqual(say('fr', 'playerCount'), ['0 joueur', '1 joueur', '2 joueurs']);
  assert.deepEqual(say('en', 'playerCount'), ['0 players', '1 player', '2 players']);
  assert.deepEqual(say('fr', 'gameCount'), ['0 partie', '1 partie', '2 parties']);
  assert.deepEqual(say('fr', 'needMore'), ['Il faut 0 joueur de plus', 'Il faut 1 joueur de plus', 'Il faut 2 joueurs de plus']);
  assert.deepEqual(say('fr', 'awayCount'), ['0 absent', '1 absent', '2 absents']);
});

test('the device language and the French voice', () => {
  for (const tag of ['fr', 'fr-CA', 'fr-FR', 'FR-ca']) assert.equal(detect(tag), 'fr', tag);
  for (const tag of ['en', 'en-CA', 'es', 'fry', 'frr-DE', '', undefined]) assert.equal(detect(tag), 'en', String(tag));
  const voices = (...tags) => tags.map((lang) => ({ lang }));
  assert.equal(frenchVoice(voices('en-US', 'fr-FR', 'fr-CA')).lang, 'fr-CA');
  assert.equal(frenchVoice(voices('en-US', 'fr_FR')).lang, 'fr_FR');
  assert.equal(frenchVoice(voices('en-US', 'fr_FR', 'fr_CA')).lang, 'fr_CA');
  assert.equal(frenchVoice(voices('en-US')), undefined);
});

test('files with French column titles load too', () => {
  for (const title of ['Nom', 'Prénom', 'Prénom'.normalize('NFD'), 'prenom', 'Nom complet', 'Nom de famille', 'Joueur', 'Joueuses', 'Name', 'Player name']) assert.deepEqual(namesFromFile(`${title};Niveau\nÉtienne;3\nZoé;4`), ['Étienne', 'Zoé'], title);
  assert.deepEqual(namesFromFile('Noémie\nNomi'), ['Noémie', 'Nomi']);
});

let app;
before(async () => { app = await open(); });
after(() => close(app));

async function visit(t, locale, options = {}) {
  const context = await app.browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block', locale, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (e) => assert.fail(e));
  await page.addInitScript(() => {
    window.spoken = [];
    speechSynthesis.speak = (u) => window.spoken.push([u.lang, u.text]);
  });
  await page.goto(app.url);
  return page;
}
async function saveGroup(page, names = NAMES) {
  await page.click('[data-act=import]');
  await page.fill('#paste', names.join('\n'));
  await page.click('[data-act=merge]');
}
const store = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const lang = (page) => page.getAttribute('html', 'lang');
const all = (page, sel) => page.$$eval(sel, (els) => els.map((el) => el.textContent));
const only = async (page, language, screen) => assert.deepEqual(foreign(await page.evaluate(findWords), language), [], screen);

test('first visit follows the device, then the choice is kept', async (t) => {
  assert.equal(await lang(await visit(t, 'fr-FR')), 'fr');
  assert.equal(await lang(await visit(t, 'es-MX')), 'en');
  const page = await visit(t, 'en-CA');
  assert.equal(await page.textContent('#start'), 'Start round 1');
  assert.equal(await page.textContent('#lang'), 'Français');
  await page.click('#lang');
  assert.equal(await page.textContent('#start'), 'Commencer la ronde 1');
  assert.equal(await page.textContent('#lang'), 'English');
  assert.equal(await page.getAttribute('link[rel=manifest]', 'href'), 'manifest.fr.webmanifest');
  await only(page, 'fr', 'opening screen');
  await page.reload();
  assert.equal(await lang(page), 'fr', 'kept after a reload');

  // Deleting the data is not a reason to change language.
  await saveGroup(page);
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=history]');
  const asked = page.waitForEvent('dialog').then(async (d) => { const text = d.message(); await d.accept(); return text; });
  await page.click('[data-act=clear]');
  assert.deepEqual(foreign([await asked], 'fr'), []);
  await page.waitForSelector('#plan');
  await page.reload();
  assert.equal(await lang(page), 'fr', 'kept after deleting everything');
});

test('switching on the opening screens keeps ticks, names and numbers', async (t) => {
  const page = await visit(t, 'en-CA');
  await page.fill('#players', '11');
  await page.click('#lang'); // straight from the field, without pressing Enter
  assert.equal(await page.inputValue('#players'), '11');
  await saveGroup(page);
  assert.deepEqual(await all(page, '.ready .dir b'), SORTED, 'A to Z in French');
  await page.click('.person:has-text("Étienne")');
  const before = (await store(page)).draft;
  await page.click('#lang');
  assert.deepEqual(await all(page, '.ready .dir b'), SORTED, 'A to Z in English');
  assert.equal(await page.textContent('#tally'), '9 here');
  assert.equal(await page.textContent('#sums'), '1 missing. 8 play, 1 rests');
  await page.click('#lang');
  assert.equal(await page.textContent('#tally'), '9 présents');
  assert.equal(await page.textContent('#sums'), '1 absent. 8 jouent, 1 au repos');
  assert.deepEqual((await store(page)).draft, before);
});

test('switching during a session changes the words and nothing else', async (t) => {
  const page = await visit(t, 'fr-CA');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.ok((await all(page, '.person b')).includes('Joueur 1'));
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=players]');
  assert.equal(await page.getAttribute('[data-name=p2]', 'placeholder'), 'Joueur 2');
  await page.fill('[data-name=p1]', 'Étienne');
  await page.click('#sheet .top [data-act=organise]');
  await page.click('#sheet .top [data-act=close]');
  await page.click('[data-act=new]');
  const before = await store(page);

  const change = async (to) => {
    await page.click('.top [data-act=organise]');
    await page.click(`#sheet [data-act=lang][data-id=${to}]`);
    await only(page, to, 'menu');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'lang', 'focus stays on the switch');
    await page.click('#sheet .top [data-act=close]');
    assert.equal(await lang(page), to);
  };
  await change('en');
  assert.equal(await page.textContent('h1'), 'Round 2');
  assert.equal(await page.textContent('[data-act=undo]'), 'Undo round 2');
  assert.ok((await all(page, '.person b')).includes('Player 2'));
  await only(page, 'en', 'board');
  const { lang: chosen, ...rest } = await store(page);
  assert.equal(chosen, 'en');
  assert.deepEqual(rest, before, 'nothing else in storage changed');
  assert.doesNotMatch(JSON.stringify(rest), /Player|Joueur/, 'labels are never saved as names');

  // Half way through a swap.
  await page.click('.top [data-act=organise]');
  await page.click('#sheet [data-act=swap]');
  await page.click('.person[aria-label^="Étienne,"]');
  await change('fr');
  assert.equal(await page.textContent('.ask'), 'Touchez la personne à échanger avec Étienne');
  await page.click('.person[aria-label^="Joueur 2,"]');
  assert.equal(await page.textContent('[data-act=undo]'), "Défaire l'échange");
  await only(page, 'fr', 'after the swap');
  await page.reload();
  assert.equal(await page.textContent('h1'), 'Ronde 2');
});

test('a French group of 26 fits on one screen, before and after the start', async (t) => {
  const page = await visit(t, 'fr-CA');
  await saveGroup(page, [...NAMES, 'André', 'Benoît', 'Chloé', 'Émilie', 'François', 'Hélène', 'Isabelle', 'Jacques', 'Karine', 'Luc', 'Mélanie', 'Noémie', 'Olivier', 'Pierre-Luc', 'Renée', 'Thérèse']);
  await page.click('.person:has-text("Luc")');
  await page.click('.person:has-text("Karine")');
  await page.fill('#courts', '5');
  await page.press('#courts', 'Enter');
  const scrolls = () => page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1);
  assert.equal(await scrolls(), false, 'ticks');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.equal(await scrolls(), false, 'names');
  await page.click('[data-act=view]');
  assert.equal(await scrolls(), false, 'courts');
});

test('announcements, errors and confirmations are in French', async (t) => {
  const page = await visit(t, 'fr-CA');
  await saveGroup(page);
  await page.click('[data-act=add]');
  await page.click('[value=today]');
  assert.equal(await page.$eval('#new-name', (el) => el.validationMessage), 'Remplissez ce champ.');
  await page.fill('#new-name', 'Kim');
  await page.click('[value=today]');
  assert.equal(await page.textContent('#live'), 'Nom ajouté\u00a0: Kim');
  await only(page, 'fr', 'added');

  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=copy]');
  await page.waitForFunction(() => document.querySelector('#done').textContent.includes('copiés'));
  await only(page, 'fr', 'copied');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#sheet [data-act=download]')]);
  assert.equal(download.suggestedFilename(), 'picklematcher-groupe.txt');
  const parts = [];
  for await (const part of await download.createReadStream()) parts.push(part);
  assert.deepEqual(namesFromFile(Buffer.concat(parts).toString()), SORTED);
  await page.setInputFiles('#file', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('\n') });
  await page.getByText('Aucun nom trouvé').waitFor();
  await only(page, 'fr', 'empty file');
  await page.fill('#paste', 'Ana\nLuc');
  await page.click('[data-act=merge]');
  assert.equal(await page.textContent('.notice span'), '1 nom ajouté, 1 déjà là');
  await page.click('[data-act=remove] >> nth=0');
  assert.match(await page.textContent('.notice span'), /^Nom retiré\u00a0: /);
  await page.click('[data-act=regroup]');
  await only(page, 'fr', 'undone');
  const asked = page.waitForEvent('dialog').then(async (d) => { const text = d.message(); await d.dismiss(); return text; });
  await page.click('[data-act=disband]');
  assert.deepEqual(foreign([await asked], 'fr'), []);
  await page.click('#sheet .top [data-act=organise]');
  await page.click('#sheet .top [data-act=close]');

  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  await page.click('[data-act=new]');
  assert.equal(await page.textContent('#live'), 'La ronde 2 est prête');
  await page.waitForTimeout(650);
  await page.click('[data-act=undo]');
  await only(page, 'fr', 'round undone');
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=reshuffle]');
  await only(page, 'fr', 'reshuffled');
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=history]');
  await page.waitForSelector('.history');
  assert.match(await page.textContent('.history b'), /(janv|févr|mars|avr|mai|juin|juill|août|sept|oct|nov|déc)/, 'French date');
  await only(page, 'fr', 'past sessions');
});

test('rounds are read aloud in the language on screen', async (t) => {
  const page = await visit(t, 'fr-CA');
  await saveGroup(page, NAMES.slice(0, 5));
  const read = async () => {
    await page.click('.top [data-act=organise]');
    await page.click('#sheet [data-act=speak]');
    await page.click('#sheet .top [data-act=close]');
    return page.evaluate(() => window.spoken.splice(0));
  };
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  const [court, resting] = await read();
  assert.match(court[0], /^fr-/);
  assert.match(court[1], /^Terrain 1\. \S+ et \S+, contre \S+ et \S+\.$/);
  assert.match(resting[1], /^Au repos\u00a0: \S+\.$/);
  await page.click('.top [data-act=organise]');
  await page.click('#sheet [data-act=lang][data-id=en]');
  await page.click('#sheet .top [data-act=close]');
  const english = await read();
  assert.equal(english[0][0], 'en-US');
  assert.match(english[0][1], /^Court 1\. \S+ and \S+, versus \S+ and \S+\.$/);
  assert.match(english[1][1], /^Resting: \S+\.$/);
});

test('reopens offline in the chosen language', async (t) => {
  const page = await visit(t, 'en-CA', { serviceWorkers: 'allow' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.click('#lang');
  await page.context().setOffline(true);
  await page.reload();
  assert.equal(await page.textContent('#start'), 'Commencer la ronde 1');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.equal(await page.textContent('h1'), 'Ronde 1');
  const missing = await page.evaluate(async () => (await Promise.all(['i18n.js', 'manifest.fr.webmanifest'].map((f) => caches.match(f)))).filter((r) => !r).length);
  assert.equal(missing, 0);
});
