// Plays through a session in Chrome: the board fits, and every organiser change shows on it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

let server;
let browser;
let url;
before(async () => {
  server = spawn(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))], { env: { ...process.env, PORT: '0' } });
  const [line] = await once(server.stdout, 'data');
  url = String(line).match(/http\S+/)[0];
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
  server?.kill();
});

/** Opens a session with the given names. */
async function begin(t, viewport, names, courts) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);
  await page.goto(url);
  await page.fill('#courts', String(courts));
  await page.press('#courts', 'Enter');
  await page.click('#app [data-act=players]');
  await page.click('#d-paste summary');
  await page.fill('#paste', names.join('\n'));
  await page.click('[data-act=paste]');
  await page.click('[data-act=close]');
  await page.click('[data-act=start]');
  await page.waitForSelector('.dir');
  return page;
}
const GROUP = 'Ana Ben Carla Dev Elena Farah Gus Hannah Ivan Jo Kenji Leila Marcus Nadia Omar Priya Quentin Rosa Sam Tessa Umar Vera Will Xavier Yuki Zoe'.split(' ');
const board = (page) => page.$$eval('.person', (els) => els.map((el) => el.getAttribute('aria-label')));
const scrolls = (page) => page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1);

test('the whole group fits on one screen without scrolling', async (t) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1180, height: 820 }, { width: 820, height: 1180 }]) {
    const page = await begin(t, viewport, GROUP, 5);
    assert.equal(await scrolls(page), false, `names at ${viewport.width}px`);
    if (viewport.width === 1180) {
      assert.equal(await page.locator('.court').count(), 5, 'landscape tablet shows courts beside names');
      await page.click('.person >> nth=3');
      const box = await page.evaluate(() => ['.dir', '#sign', '.me'].map((q) => document.querySelector(q).getBoundingClientRect().toJSON()));
      assert.ok(box[1].left >= box[0].right - 1 && box[2].top >= box[1].top, 'sign leaves the names free and starts at the top');
    } else {
      await page.click('[data-act=view]');
      assert.equal(await scrolls(page), false, `courts at ${viewport.width}px`);
    }
  }
});

test('organiser changes: swap, undo, away, late arrival, courts, reshuffle, singles', async (t) => {
  const page = await begin(t, { width: 390, height: 844 }, GROUP.slice(0, 10), 2);
  const first = await board(page);
  assert.deepEqual(first.map((l) => l.split(',')[0]), GROUP.slice(0, 10), 'alphabetical');

  // Swap someone resting with someone on court, starting from their sign.
  const rests = first.find((l) => l.includes('resting')).split(',')[0];
  const plays = first.find((l) => l.includes('court')).split(',')[0];
  await page.click(`[aria-label^="${rests},"]`);
  await page.click('[data-act=swapfrom]');
  await page.click(`[aria-label^="${plays},"]`);
  const swapped = await board(page);
  assert.ok(swapped.includes(`${plays}, resting this round`));
  assert.ok(swapped.find((l) => l.startsWith(`${rests},`)).includes('court'));
  await page.waitForTimeout(650);
  await page.click('[data-act=undo]');
  assert.deepEqual(await board(page), first);

  // Someone leaves, someone turns up, a court opens.
  await page.click('[data-act=organise]');
  await page.click('[data-step="1"][data-for=live-courts]');
  await page.click('#sheet [data-act=players]');
  await page.click('[aria-label="Ana is here"]');
  for (const name of ['Zed', 'Kit', 'Lou']) {
    await page.fill('[data-form=add] input', name);
    await page.click('[data-form=add] button');
  }
  await page.click('#sheet [data-act=organise]');
  await page.click('[data-act=close]');
  assert.ok((await board(page)).includes('Zed, playing from the next round'));
  await page.click('[data-act=organise]');
  await page.click('[data-act=reshuffle]');
  const after = await board(page);
  assert.equal(after.length, 12);
  assert.ok(!after.some((l) => l.startsWith('Ana,')));
  assert.equal(after.filter((l) => l.includes('court 3')).length, 4);

  // A double tap on New round makes one round, not a round and an undo.
  await page.waitForTimeout(650);
  await page.click('[data-act=undo]');
  await page.dblclick('[data-act=new]');
  assert.match(await page.textContent('h1'), /Round 2/);

  // Reload keeps everything; singles works from the same names.
  await page.reload();
  assert.match(await page.textContent('h1'), /Round 2/);
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=home]');
  await page.check('[name=mode][value=singles]', { force: true });
  await page.click('[data-act=start]');
  await page.waitForSelector('.dir');
  assert.equal((await board(page)).filter((l) => l.includes('against')).length, 4);
});

test('stepping down marks named players away instead of losing them', async (t) => {
  const page = await begin(t, { width: 390, height: 844 }, GROUP.slice(0, 6), 1);
  await page.click('[data-act=organise]');
  await page.click('#sheet [data-act=home]');
  await page.click('[data-step="-1"][data-for=players]');
  assert.equal(await page.inputValue('#players'), '5');
  await page.click('#app [data-act=players]');
  assert.equal(await page.inputValue('[data-name=p6]'), 'Farah');
  assert.equal(await page.isChecked('#here-p6'), false);
});
