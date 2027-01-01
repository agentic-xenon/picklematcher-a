// The saved group: import, the weekly start, late regulars, editing, backup and older data.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { close, open } from '../testing/chrome.js';
import { compare, decode, namesFromFile, namesFromPaste } from '../public/group.js';

const KEY = 'picklematcher.design-a';
const GROUP = 'Ana Ben Carla Dev Elena Farah Gus Hannah Ivan Jo Kenji Leila Marcus Nadia Omar Priya Quentin Rosa Sam Tessa Umar Vera Will Xavier Yuki Zoe'.split(' ');

test('reads names from pasted text and files', () => {
  assert.deepEqual(namesFromFile('\ufeffName,Phone\r\n"Lee, Ana",1\r\nBen,2\r\n\r\n'), ['Lee Ana', 'Ben']);
  assert.deepEqual(namesFromFile('Ana;x\nBen;y'), ['Ana', 'Ben']);
  assert.deepEqual(namesFromFile('1. Ana\n2. Ben\n'), ['Ana', 'Ben']);
  assert.deepEqual(namesFromFile('Ana, Ben, Carla'), ['Ana', 'Ben', 'Carla']);
  assert.deepEqual(namesFromFile(''), []);
  assert.deepEqual(namesFromPaste('Ana\t12\nBen\t14'), ['Ana', 'Ben']);
  assert.deepEqual(compare(['Jo Anne'], ['jo anne', ' JOANNE', 'Ana', 'ana ', 'Ben']), { fresh: ['Ana', 'Ben'], known: 3 });
  assert.equal(decode(new Uint8Array([0x5a, 0x6f, 0xeb])), 'Zoë', 'Windows encoding');
  assert.equal(decode(new Uint8Array([0xff, 0xfe, 0x5a, 0, 0x6f, 0])), 'Zo', 'UTF-16');
  assert.equal(decode(new TextEncoder().encode('Zoë')), 'Zoë');
});

let app;
before(async () => { app = await open(); });
after(() => close(app));

async function visit(t, saved) {
  const context = await app.browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'en-CA', permissions: ['clipboard-read', 'clipboard-write'] });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (e) => assert.fail(e));
  if (saved) await page.addInitScript(([k, v]) => localStorage.getItem(k) ?? localStorage.setItem(k, v), [KEY, JSON.stringify(saved)]);
  await page.goto(app.url);
  return page;
}
async function withGroup(t, names = GROUP) {
  const page = await visit(t);
  await page.click('[data-act=import]');
  await page.fill('#paste', names.join('\n'));
  await page.click('[data-act=merge]');
  return page;
}
const ticked = (page) => page.$$eval('.ready [aria-checked=true] b', (els) => els.map((e) => e.textContent));
const listed = (page) => page.$$eval('.ready .dir b', (els) => els.map((e) => e.textContent));
const editGroup = async (page) => {
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=group]');
};
const newSession = async (page) => {
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=home]');
  await page.waitForSelector('.setup');
};
const store = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

test('weekly start: 26 regulars, 4 missing, 4 taps and Start', async (t) => {
  const page = await withGroup(t);
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1), false, 'the whole group is on one screen');
  assert.equal((await ticked(page)).length, 26);
  const missing = ['Ben', 'Gus', 'Priya', 'Zoe'];
  for (const name of missing) await page.click(`.person:has-text("${name}")`);
  assert.equal(await page.textContent('#here'), '22');
  await page.reload();
  assert.deepEqual(await ticked(page), GROUP.filter((n) => !missing.includes(n)), 'ticks survive a reload');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.deepEqual(await page.$$eval('.person b', (els) => els.map((e) => e.textContent)), GROUP.filter((n) => !missing.includes(n)));

  // A regular turns up late: they are first in the list, one tick away.
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=players]');
  assert.deepEqual(await page.$$eval('.people li', (els) => els.slice(0, 5).map((li) => li.querySelector('input.field').value)), [...missing, 'Ana']);
  await page.click('[aria-label="Gus is here"]');
  await page.click('#sheet [data-act=organise]');
  await page.click('[data-act=close]');
  assert.ok(await page.locator('[aria-label="Gus, playing from the next round"]').count());

  await newSession(page);
  assert.deepEqual(await ticked(page), GROUP, 'everyone is ticked again');
  await page.click('[data-act=untickall]');
  assert.equal(await page.textContent('#here'), '0');
  assert.equal(await page.isDisabled('#start'), true);
  await page.click('[data-act=tickall]');
  assert.equal(await page.textContent('#here'), '26');
});

test('numbers only is as fast as before, and both ways are offered', async (t) => {
  const page = await visit(t);
  for (const act of ['import', 'file', 'group', 'start']) assert.ok(await page.isVisible(`.setup [data-act=${act}]`), act);
  await page.click('[data-step="1"][data-for=players]');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.equal(await page.locator('.person').count(), 9);
  await newSession(page);
  assert.equal(await page.inputValue('#players'), '9');
});

test('add someone: just today, or kept in the group', async (t) => {
  const page = await withGroup(t, GROUP.slice(0, 8));
  const add = async (name, how) => {
    await page.click('[data-act=add]');
    await page.fill('#new-name', name);
    await page.click(`[value=${how}]`);
  };
  await add('Kit', 'today');
  await add('Lou', 'group');
  assert.equal(await page.textContent('#here'), '10');
  await page.click('.person:has-text("Ana")');
  await add(' ana', 'today'); // already a regular: ticked, not doubled
  assert.equal((await listed(page)).filter((n) => /ana/i.test(n)).length, 1);
  assert.equal(await page.textContent('#here'), '10');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.equal(await page.locator('.person').count(), 10);

  // The same choice exists mid-session.
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=players]');
  await page.fill('[data-form=add] input', 'Mo');
  await page.click('[data-form=add] [value=group]');
  await page.fill('[data-form=add] input', 'Pat');
  await page.click('[data-form=add] [value=today]');
  await page.click('#sheet [data-act=organise]');
  await page.click('[data-act=close]');
  assert.equal(await page.locator('.person').count(), 12);
  await newSession(page);
  assert.deepEqual(await listed(page), [...GROUP.slice(0, 8), 'Lou', 'Mo']);
});

test('import from a file, then add to or replace the group', async (t) => {
  const page = await visit(t);
  const choose = async (name, text) => page.setInputFiles('#file', { name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await choose('group.csv', 'Name,Level\nAna,3\nBen,4\nJo Anne,2\nDev,3\n');
  await page.getByText('4 names.').waitFor();
  await page.click('[data-act=merge]');
  assert.deepEqual(await listed(page), ['Ana', 'Ben', 'Dev', 'Jo Anne']);
  await editGroup(page);
  await page.click('#d-pairs summary');
  await page.selectOption('[name=a]', { label: 'Ana' });
  await page.selectOption('[name=b]', { label: 'Ben' });
  await page.click('[data-form=pair] button');
  await page.click('#sheet [data-act=organise]');

  await page.click('#sheet [data-act=import]');
  await choose('more.txt', 'joanne\n ANA \nElena');
  await page.getByText('3 names. 2 repeated or already in the group.').waitFor();
  await page.click('[data-act=merge]');
  assert.match(await page.textContent('.notice'), /1 added, 2 already there/);
  await page.click('[data-act=organise] >> nth=-1');
  await page.click('#sheet [data-act=import]');
  await page.fill('#paste', 'Ana\nBen\nZoe');
  await page.click('[data-act=replace]');
  assert.deepEqual((await store(page)).draft.players.map((p) => p.name), ['Ana', 'Ben', 'Zoe']);
  assert.equal((await store(page)).draft.pairs.length, 1, 'pair kept when both are still there');
  await page.click('[data-act=regroup]');
  assert.deepEqual((await store(page)).draft.players.map((p) => p.name), ['Ana', 'Ben', 'Jo Anne', 'Dev', 'Elena']);
});

test('editing the group is undoable and leaves past sessions alone', async (t) => {
  const page = await withGroup(t, GROUP.slice(0, 8));
  await editGroup(page);
  await page.click('#d-pairs summary');
  await page.selectOption('[name=a]', { label: 'Ana' });
  await page.selectOption('[name=b]', { label: 'Ben' });
  await page.click('[data-form=pair] button');
  await page.click('[data-act=organise] >> nth=-1');
  await page.click('[data-act=close]');
  await page.click('[data-act=start]');
  await page.waitForSelector('.round');
  assert.ok(await page.locator('[aria-label^="Ana, court"][aria-label$="with Ben"]').count(), 'fixed pair plays together');
  const before = (await store(page)).sessions;
  await newSession(page);

  await editGroup(page);
  await page.fill('[aria-label="Name for Carla"]', 'Carla B');
  await page.fill('[aria-label="Name for Dev"]', '');
  await page.press('[aria-label="Name for Dev"]', 'Enter');
  await page.click('[aria-label="Remove Ana"]');
  await page.click('[aria-label="Remove Elena"]');
  await page.click('#sheet [data-act=organise]');
  await page.click('[data-act=close]');
  assert.deepEqual(await listed(page), ['Ben', 'Carla B', 'Dev', 'Farah', 'Gus', 'Hannah']);
  await editGroup(page); // undo is still there after closing the sheet
  await page.click('[data-act=regroup]');
  await page.click('[data-act=regroup]');
  const now = await store(page);
  assert.equal(now.draft.players.length, 8);
  assert.equal(now.draft.pairs.length, 1, 'the pair comes back too');
  assert.deepEqual(now.sessions, before);

  // Removing the last person, then undoing.
  for (let i = 0; i < 8; i++) await page.click('#sheet [data-act=remove] >> nth=0');
  assert.equal((await store(page)).draft.players.every((p) => !p.name), true);
  await page.click('[data-act=regroup]');
  assert.equal((await store(page)).draft.players.length, 1);
});

test('the list can be copied, saved as a file and loaded back', async (t) => {
  const page = await withGroup(t, ['Zoë', 'Ana', 'Łukasz']);
  await page.click('.person:has-text("Ana")');
  await page.click('[data-act=organise]');
  await page.click('[data-act=copy]');
  await page.waitForFunction(() => document.querySelector('#done').textContent.startsWith('Copied 3'));
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.deepEqual(namesFromPaste(text), ['Ana', 'Łukasz', 'Zoë'], 'missing people are still in the copy');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=download]')]);
  assert.equal(download.suggestedFilename(), 'picklematcher-group.txt');
  const parts = [];
  for await (const part of await download.createReadStream()) parts.push(part);
  assert.deepEqual(namesFromFile(decode(Buffer.concat(parts))), ['Ana', 'Łukasz', 'Zoë']);
});

test('data saved by the first version still loads', async (t) => {
  const player = (i, name, active = true) => ({ id: `p${i}`, name, active, credit: 0 });
  const session = { id: 'old', created: 1, mode: 'doubles', courts: 1, view: 0, pairs: [], players: ['Ana', 'Ben', 'Dev', 'Jo'].map((n, i) => player(i + 1, n)), rounds: [{ matches: [{ teams: [['p1', 'p2'], ['p3', 'p4']] }], resting: [] }] };
  const base = { sessions: [session], text: 'normal', view: 'names', autoRead: false, awake: false };
  const page = await visit(t, { ...base, draft: { mode: 'doubles', courts: 1, pairs: [['p1', 'p2']], players: [player(1, 'Ana'), player(2, 'Ben', false), player(3, 'Dev'), player(4, 'Jo'), player(5, '')] } });
  assert.deepEqual(await listed(page), ['Ana', 'Ben', 'Dev', 'Jo', 'Player 5']);
  assert.deepEqual(await ticked(page), ['Ana', 'Dev', 'Jo', 'Player 5']);
  assert.deepEqual((await store(page)).sessions, [session]);
  await page.goto(`${app.url}/#session/old`);
  await page.waitForSelector('.round');
  assert.equal(await page.locator('[aria-label="Ana, court 1, with Ben"]').count(), 1);

  const numbers = await visit(t, { ...base, sessions: [], draft: { mode: 'singles', courts: 3, pairs: [], players: [1, 2, 3].map((i) => player(i, '')) } });
  assert.equal(await numbers.inputValue('#players'), '3');
  assert.equal(await numbers.inputValue('#courts'), '3');
});

test('names typed during a session without a group can become the group', async (t) => {
  const page = await visit(t);
  await page.click('[data-act=start]');
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=players]');
  await page.fill('[data-name=p1]', 'Ana');
  await page.fill('[data-name=p2]', 'Ben');
  await page.click('#sheet [data-act=organise]');
  await page.click('#sheet [data-act=players]');
  await page.click('[data-act=keepnames]');
  assert.equal(await page.locator('.people li').count(), 8, 'nobody is listed twice');
  await page.click('#sheet [data-act=organise]');
  await page.click('#sheet [data-act=home]');
  await page.waitForSelector('.ready');
  assert.deepEqual(await listed(page), ['Ana', 'Ben']);
});

test('installed copy is named and cached as design A', async () => {
  const get = async (path) => (await fetch(`${app.url}/${path}`)).text();
  const manifest = JSON.parse(await get('manifest.webmanifest'));
  assert.deepEqual([manifest.name, manifest.short_name], ['Picklematcher A', 'Picklematcher A']);
  assert.match(await get('index.html'), /<title>Picklematcher A<\/title>/);
  const sw = await get('sw.js');
  assert.match(sw, /CACHE = 'picklematcher\.design-a-\d+'/);
  const files = [...sw.match(/FILES = \[(.*?)\]/s)[1].matchAll(/'(.*?)'/g)].map((m) => m[1]);
  assert.ok(files.includes('group.js'));
  for (const f of files) {
    assert.ok(!f.startsWith('/'), `${f} is relative`);
    assert.equal((await fetch(`${app.url}/${f}`)).status, 200, f);
  }
  for (const f of ['app.js', 'index.html', 'styles.css', 'manifest.webmanifest']) assert.doesNotMatch(await get(f), /—/, `${f} has no em dash`);
});
