// Opens every screen in Chrome at narrow widths and enlarged text, in one language, and checks
// that nothing is cropped, overlapping, off the side or in the wrong language.
// The test/layout-*.test.js files share this work so that they can run at the same time.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { translate } from '../public/i18n.js';
import { findProblems, findWords, foreign } from './checks.js';
import { close, open } from './chrome.js';

// `root` is the browser's font size setting; `boost` enlarges drawn text without
// changing rem or em, as phone accessibility settings can.
export const WIDE = 'Verdana, "DejaVu Sans", sans-serif';
const TEXT = [
  { name: 'default text', root: 16 },
  { name: 'large text', root: 24 },
  { name: 'largest text', root: 32 },
  { name: 'boosted text', root: 16, boost: 160 },
  { name: 'double boosted text', root: 16, boost: 200 },
  { name: 'default text in a wide font', root: 16, font: WIDE },
  { name: 'largest text in a wide font', root: 32, font: WIDE },
  { name: 'boosted text in a wide font', root: 16, boost: 160, font: WIDE },
];
const NAMES = ['Ana', 'Ben', 'Christopher', 'Dominique', 'Jean-François', 'Jo Anne', 'Marie-Ève', 'Geneviève', 'Maximilian', 'Étienne'];

const prepare = (page, text) => page.evaluate(`window.everyText = ${JSON.stringify(text)}; window.findProblems = ${findProblems}`);
/** Runs in the page: the current screen at every text setting. */
export async function everySize(width) {
  const found = [];
  const { style } = document.documentElement;
  for (const { name, root, boost, font } of [...window.everyText, { root: 16 }]) {
    style.fontSize = `${root}px`;
    style.setProperty('-webkit-text-size-adjust', `${boost ?? 100}%`);
    document.body.style.fontFamily = font ?? '';
    dispatchEvent(new Event('resize')); // the app fits itself again in the next frame, or the one after
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    if (name) found.push(...window.findProblems(width).map((p) => `${name}: ${p}`));
  }
  return found;
}

export function checkLayout(lang, sizes, mobile = true) {
  const say = (key, values) => translate(lang, key, values);
  let app;
  before(async () => { app = await open(); });
  after(() => close(app));

  test(`${lang}: nothing is cropped`, { concurrency: 2 }, async (t) => {
    await Promise.all(sizes.map(([width, height]) => t.test(`${lang}, ${width}px`, async () => {
      // Without animations, so that everything is measured where it ends up.
      const context = await app.browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', locale: `${lang}-CA` });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(15_000); // many of these run at once
        const found = [];
        const check = async (screen) => {
          found.push(...(await page.evaluate(everySize, width)).map((p) => `${screen}, ${p}`));
          found.push(...foreign(await page.evaluate(findWords), lang).map((w) => `${screen}: "${w}" is not in the ${lang} list`));
        };
        const count = async (id, n) => {
          await page.fill(id, String(n));
          await page.press(id, 'Enter');
        };
        const organise = async (act) => {
          await page.click('.top [data-act=organise]');
          if (act) await page.click(`#sheet [data-act=${act}]`);
        };
        const backToBoard = async () => {
          await page.click('#sheet .top [data-act=organise]');
          await page.click('#sheet .top [data-act=close]');
        };
        const sign = async (who, screen) => {
          await page.click(`.person${who} >> nth=0`);
          await check(screen);
          await page.click('[data-act=closesign]');
        };
        const switchView = async () => (await page.isVisible('[data-act=view]')) && page.click('[data-act=view]');

        // No group yet
        await page.goto(app.url);
        await prepare(page, TEXT);
        await count('#courts', 20);
        await count('#players', 80);
        await check('setup, two digits');
        await count('#courts', 2);
        await count('#players', 3);
        await check('setup, too few players');
        await page.click('[data-act=group]');
        await check('type names, first time');
        await page.click('#sheet [data-act=close]');
        await page.click('[data-act=import]');
        await check('import, first time');
        await page.fill('#paste', NAMES.join('\n'));
        await page.click('[data-act=merge]');

        // The saved group
        for (const size of ['normal', 'large', 'xl']) {
          await organise();
          await page.click(`[data-act=text][data-id=${size}]`);
          await check(`organise the group, ${size}`);
          await page.click('[data-act=close]');
          await page.click('[aria-checked] >> nth=2');
          await check(`who is here, ${size}`);
        }
        await page.click('[data-act=untickall]');
        await check('who is here, nobody');
        await page.click('[data-act=tickall]');
        await organise();
        await page.click('[data-act=text][data-id=normal]');
        await page.click('#sheet [data-act=download]');
        await check('saved as a file');
        await page.click('#sheet [data-act=import]');
        await page.fill('#paste', 'Ana');
        await check('import into a group');
        await page.click('[data-act=merge]');
        await check('imported');
        await page.click('#d-pairs summary');
        await check('pick a pair');
        await page.selectOption('[name=a]', { label: 'Jean-François' });
        await page.selectOption('[name=b]', { label: 'Christopher' });
        await page.click('[data-form=pair] button');
        await page.click(`[aria-label="${say('remove', { name: 'Maximilian' })}"]`);
        await check('edit group');
        await page.click('[data-act=regroup]');
        await page.fill('[data-form=member] input', 'Jean-François');
        await page.press('[data-form=member] input', 'Enter');
        await check('already in the group');
        await page.fill('[data-name] >> nth=0', 'Ben');
        await page.press('[data-form=member] input', 'Enter');
        await backToBoard();
        await organise('group');
        await check('two people with one name');
        await page.fill('[data-name] >> nth=0', 'Ana');
        await backToBoard();
        await page.click('[data-act=add]');
        await check('add player');
        await page.fill('#new-name', 'Jean-François');
        await page.click('[value=today]');
        await check('already here');
        await page.fill('#new-name', 'Kit');
        await page.click('[value=today]');
        await check('who is here, with a guest');

        // A session
        await page.click('[data-act=start]');
        await page.waitForSelector('.round .dir');
        await page.click('[data-act=new]');
        await check('undo in place of a new round');
        for (const size of ['normal', 'large', 'xl']) {
          await organise();
          await page.click(`[data-act=text][data-id=${size}]`);
          await check(`organise, ${size}`);
          await page.click('[data-act=close]');
          await check(`by name, ${size}`);
          await switchView();
          await check(`by court, ${size}`);
          await switchView();
        }
        await sign('[aria-label^="Christopher, "]', 'sign');
        await sign('[aria-label^="Jean-François, "]', 'sign, hyphen');
        await sign(':has(.tile.off)', 'sign, resting');
        await organise('players');
        await check('players in session');
        await page.fill('[data-form=add] input', 'Marie-Ève');
        await page.click('[data-form=add] [value=today]');
        await check('already playing');
        await page.fill('[data-form=add] input', 'Pierre-Luc');
        await page.click('[data-form=add] [value=today]');
        await backToBoard();
        await check('someone joins next round');
        await sign('[aria-label^="Pierre-Luc, "]', 'sign, next round');
        await organise('swap');
        await check('swapping');
        await page.click('.person[aria-label^="Jean-François, "]');
        await check('swapping with');
        await page.click('.person[aria-label^="Christopher, "]');
        await check('swapped');
        await page.click('[data-act=prev]');
        await check('finished round');
        await sign('[aria-label^="Christopher, "]', 'sign, finished round');
        await organise();
        await check('organise, finished round');
        await page.click('#sheet [data-act=home]');
        await page.waitForSelector('#foot [data-act=open]');
        await check('setup with a session');
        await organise('history');
        await page.waitForSelector('.history');
        await check('past sessions');
        assert.deepEqual(found, []);
      } finally {
        await context.close();
      }
    })));
  });
}

// The board and the full-screen sign size their text from the screen, so a name can miss by a few pixels
// at one size only. Sweep many sizes, with long names, two-digit courts and both fonts.
const SCREENS = [[280, 740], [320, 568], [360, 740], [390, 844], [412, 915], [430, 932], [740, 360], [1180, 820]];
const LONG = ['Jean-François', 'Marie-Ève', 'Geneviève', 'Étienne', 'Élodie', 'Christopher', 'Marie-Christine', 'Maximilienne', 'Jean-Sébastien T', 'Alexandra Desrosiers-Lamontagne', 'Anne-Sophie', 'Éloïse'];
const sweep = (step) => [undefined, WIDE].flatMap((font) => [
  ...Array.from({ length: Math.floor(20 / step) + 1 }, (_, i) => ({ root: 14 + i * step })),
  ...[130, 160, 200].map((boost) => ({ root: 16, boost })),
].map((text) => ({ ...text, font, name: `${text.root}px${text.boost ? ` boosted to ${text.boost}%` : ''}${font ? ', wide font' : ''}` })));

/** Twelve courts, people resting and one joining next round. Signs only need a few people, so the rest of the courts repeat. */
function busySession(view, full) {
  const courts = Array.from({ length: 12 }, (_, c) => (full ? c : c === 11 ? 1 : 0));
  const count = full ? 52 : 12;
  const players = Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, name: `${LONG[i % LONG.length]}${i < LONG.length ? '' : ` ${i}`}`, active: true, credit: 0 }));
  const ids = players.map((p) => p.id);
  const round = { matches: courts.map((c) => ({ teams: [ids.slice(c * 4, c * 4 + 2), ids.slice(c * 4 + 2, c * 4 + 4)] })), resting: ids.slice(-4, -1) };
  const session = { id: 'busy', created: 1, mode: 'doubles', courts: 12, view, pairs: [], players, rounds: [round, round] };
  return { version: 2, draft: { mode: 'doubles', courts: 2, players: [], pairs: [] }, sessions: [session], text: 'normal', view: 'names', autoRead: false, awake: false };
}

export function checkBoardSizes(lang) {
  let app;
  before(async () => { app = await open(); });
  after(() => close(app));
  test(`${lang}: the board and the sign at many text sizes`, { concurrency: 3 }, async (t) => {
    await Promise.all(SCREENS.map(([width, height]) => t.test(`${lang}, ${width} by ${height}`, async () => {
      const context = await app.browser.newContext({ viewport: { width, height }, isMobile: width < 900, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', locale: `${lang}-CA` });
      try {
        const found = [];
        const visit = async (view, full) => {
          const page = await context.newPage();
          page.setDefaultTimeout(15_000); // many of these run at once
          await page.addInitScript((saved) => localStorage.setItem('picklematcher.design-a', saved), JSON.stringify(busySession(view, full)));
          await page.goto(`${app.url}/#session/busy`);
          await prepare(page, sweep(full ? 10 : 1.5));
          const check = async (screen) => found.push(...(await page.evaluate(everySize, width)).map((p) => `${view ? '' : 'finished, '}${screen}, ${p}`));
          return { page, check };
        };
        for (const view of [1, 0]) {
          const { page, check } = await visit(view);
          // Court 1, court 12, resting, next round. The longest names are among them.
          for (const id of view ? ['p1', 'p5', 'p8', 'p9', 'p10', 'p12'] : ['p7']) {
            await page.click(`.dir [data-id=${id}]`);
            await check(`sign of ${id}`);
            await page.click('[data-act=closesign]');
          }
          await page.close();
        }
        const { page, check } = await visit(1, true);
        await check('by name');
        if (await page.isVisible('[data-act=view]')) {
          await page.click('[data-act=view]');
          await check('by court');
        }
        assert.deepEqual(found, []);
      } finally {
        await context.close();
      }
    })));
  });
}
