// Opens every screen in Chrome at narrow widths and enlarged text, and checks
// that nothing is cropped, overlapping or off the side. Needs Chrome installed.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { close, open } from '../testing/chrome.js';

const WIDTHS = [280, 320, 360, 412];
// `root` is the browser's font size setting; `boost` enlarges drawn text without
// changing rem or em, as phone accessibility settings can.
const WIDE = 'Verdana, "DejaVu Sans", sans-serif';
const TEXT = [
  { name: 'default text', root: 16 },
  { name: 'large text', root: 24 },
  { name: 'largest text', root: 32 },
  { name: 'boosted text', root: 16, boost: 160 },
  { name: 'largest text in a wide font', root: 32, font: WIDE },
  { name: 'boosted text in a wide font', root: 16, boost: 160, font: WIDE },
];

let app;
let browser;
let url;
before(async () => {
  app = await open();
  ({ browser, url } = app);
});
after(() => close(app));

/** Runs in the page. Returns a description of each layout problem. */
function findProblems(width) {
  const problems = [];
  const root = document.querySelector('dialog[open]') ?? document.querySelector('#app');
  const name = (el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.id) || el.textContent.trim().slice(0, 30)}"`;
  if (document.documentElement.scrollWidth > width) problems.push(`page is ${document.documentElement.scrollWidth}px wide`);
  const els = [...root.querySelectorAll('button, input:not([type=radio]):not([type=checkbox]), .tile, [data-fit], select, textarea, summary, label, h1, h2, h3')].filter((el) => el.checkVisibility());
  const box = new Map(els.map((el) => [el, el.getBoundingClientRect()]));
  for (const el of els) {
    const { left, right } = box.get(el);
    // Signs run to the very edge on purpose; their text is checked below.
    const edge = el.closest('.stage, .history') || el.matches('.me') ? 0 : 7;
    if (left < edge - .5 || right > width - edge + .5) problems.push(`${name(el)} is off the side`);
    // Name fields may scroll while typing; counters, buttons and headings must show in full.
    if (el.matches('button, [type=number], h1, h2, h3, .tile, [data-fit], .seg label') && el.scrollWidth > el.clientWidth + 1) problems.push(`${name(el)} is cropped: needs ${el.scrollWidth}px, has ${el.clientWidth}px`);
    if (el.matches('button') && (el.offsetWidth < 44 || el.offsetHeight < 44)) problems.push(`${name(el)} is a small target: ${el.offsetWidth} by ${el.offsetHeight}px`);
    if (el.matches('button, [type=number]') && el.scrollHeight > el.clientHeight + 1) problems.push(`${name(el)} is cropped: needs ${el.scrollHeight}px of height, has ${el.clientHeight}px`);
  }
  const layer = (el) => el.closest('.top, .foot, .signfoot, .notice'); // sticky bars cover content by design
  els.forEach((a, i) => els.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a) || layer(a) !== layer(b)) return;
    const [p, q] = [box.get(a), box.get(b)];
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) problems.push(`${name(a)} overlaps ${name(b)}`);
  }));
  return problems;
}

test('narrow screens and large text', { concurrency: 4 }, async (t) => {
  await Promise.all(WIDTHS.flatMap((width) => TEXT.map((text) => t.test(`${width}px, ${text.name}`, async () => {
    const context = await browser.newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(5_000);
      await page.addInitScript(({ root, boost, font }) => {
        addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.fontSize = `${root}px`;
          if (boost) document.documentElement.style.setProperty('-webkit-text-size-adjust', `${boost}%`);
          if (font) document.body.style.fontFamily = font;
        });
      }, text);
      const found = [];
      const check = async (screen) => found.push(...(await page.evaluate(findProblems, width)).map((p) => `${screen}: ${p}`));
      const count = async (id, n) => {
        await page.fill(id, String(n));
        await page.press(id, 'Enter');
      };

      await page.goto(url);
      await count('#courts', 20);
      await count('#players', 80);
      await check('setup, two digits');
      await count('#courts', 2);
      await page.click('[data-act=import]');
      await check('import, first time');
      await page.fill('#paste', 'Ana\nBen\nChristopher\nDominique\nAlexandra\nJo Anne\nGus\nHannah\nMaximilian\nFlo');
      await page.click('[data-act=merge]');
      for (const size of ['normal', 'large', 'xl']) {
        await page.click('[data-act=organise]');
        await page.click(`[data-act=text][data-id=${size}]`);
        await check(`organise the group, ${size}`);
        await page.click('[data-act=close]');
        await page.click('[aria-checked] >> nth=2');
        await check(`who is here, ${size}`);
      }
      await page.click('[data-act=tickall]');
      await page.click('[data-act=organise]');
      await page.click('[data-act=text][data-id=normal]');
      await page.click('#sheet [data-act=import]');
      await page.fill('#paste', 'Ana');
      await check('import into a group');
      await page.click('[data-act=organise] >> nth=-1');
      await page.click('#sheet [data-act=group]');
      await page.click('#d-pairs summary');
      await page.selectOption('[name=a]', { label: 'Ana' });
      await page.selectOption('[name=b]', { label: 'Christopher' });
      await page.click('[data-form=pair] button');
      await page.click('[aria-label="Remove Maximilian"]');
      await check('edit group');
      await page.click('[data-act=regroup]');
      await page.click('#sheet [data-act=organise]');
      await page.click('[data-act=close]');
      await page.click('[data-act=add]');
      await check('add player');
      await page.fill('#new-name', 'Kit');
      await page.click('[value=today]');
      await check('who is here, with a guest');
      await page.click('[data-act=start]');
      await page.waitForSelector('.dir');
      await page.click('[data-act=new]');
      for (const size of ['normal', 'large', 'xl']) {
        await page.click('[data-act=organise]');
        await page.click(`[data-act=text][data-id=${size}]`);
        await check(`organise, ${size}`);
        await page.click('[data-act=close]');
        await check(`by name, ${size}`);
        await page.click('[data-act=view]');
        await check(`by court, ${size}`);
        await page.click('[data-act=view]');
      }
      await page.click('[aria-label^="Christopher, "]');
      await page.waitForTimeout(300); // the sign grows into place
      await check('sign');
      await page.click('[data-act=closesign]');
      await page.click('[data-act=organise]');
      await page.click('#sheet [data-act=players]');
      await check('players in session');
      await page.click('#sheet [data-act=organise]');
      await page.click('#sheet [data-act=swap]');
      await check('swapping');
      await page.click('[data-act=cancel]');
      await page.click('[data-act=prev]');
      await check('finished round');
      await page.click('[data-act=organise]');
      await page.click('#sheet [data-act=home]');
      await page.waitForSelector('#foot [data-act=open]');
      await check('setup with a session');
      await page.click('[data-act=organise]');
      await page.click('#sheet [data-act=history]');
      await page.waitForSelector('.history');
      await check('past sessions');
      assert.deepEqual(found, []);
    } finally {
      await context.close();
    }
  }))));
});
