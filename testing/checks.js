// What "nothing clips" means: checks that run inside the page, and the list of words each language may show.
import { TEXT } from '../public/i18n.js';

/** Runs in the page. Returns a description of each layout problem. */
export function findProblems(width) {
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
    // Names are checked below by their ink: a tight line box is not a cropped letter.
    if (el.matches('button:not(.name, .person), [type=number]') && el.scrollHeight > el.clientHeight + 1) problems.push(`${name(el)} is cropped: needs ${el.scrollHeight}px of height, has ${el.clientHeight}px`);
  }
  const layer = (el) => el.closest('.top, .foot, .signfoot, .notice'); // sticky bars cover content by design
  const down = els.map((el) => [el, box.get(el), layer(el)]).sort((a, b) => a[1].top - b[1].top);
  down.forEach(([a, p, over], i) => {
    for (const [b, q, under] of down.slice(i + 1)) {
      if (q.top >= p.bottom - 1) break; // everything further down is clear of this one
      if (over !== under || Math.min(p.right, q.right) - Math.max(p.left, q.left) <= 1 || Math.min(p.bottom, q.bottom) - q.top <= 1) continue;
      if (!a.contains(b) && !b.contains(a)) problems.push(`${name(a)} overlaps ${name(b)}`);
    }
  });

  // Every word, plain paragraphs too: inside whatever clips it, accents included, and not cut in two.
  const pen = document.createElement('canvas').getContext('2d');
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const known = new Map();
  const clipOf = (up) => { // what this element does to the text inside it
    if (!known.has(up)) {
      const { overflowX, overflowY } = getComputedStyle(up);
      const strict = up.matches('button, .tile, .where'); // nothing may stick out of these
      known.set(up, (strict || overflowX !== 'visible' || overflowY !== 'visible') && [up, strict ? 'hidden' : overflowY, up.getBoundingClientRect()]);
    }
    return known.get(up);
  };
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const el = node.parentElement;
    if (!node.data.trim() || el.closest('option, textarea, svg') || !el.checkVisibility()) continue;
    const css = getComputedStyle(el);
    pen.font = `${css.fontWeight} 100px ${css.fontFamily}`;
    const clips = [];
    for (let up = el; up && up !== root.parentElement; up = up.parentElement) {
      if (clipOf(up)) clips.push(clipOf(up));
    }
    // A long name may have to break inside a word at the largest sizes. The app's own words never should.
    const person = el.closest('[data-fit]:not(.where *), .many, .pairs, .ask, .notice, .note, .people');
    for (const { 0: word, index } of node.data.matchAll(/[^\s-]+-?/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + word.length);
      const lines = [...range.getClientRects()].filter((r) => r.width);
      if (!person && new Set(lines.map((r) => Math.round(r.top))).size > 1) problems.push(`"${word}" is cut in two in ${name(el)}`);
      const m = pen.measureText(word);
      for (const r of lines) {
        const scale = r.height / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
        const top = r.top + (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * scale;
        const bottom = r.bottom - (m.fontBoundingBoxDescent - m.actualBoundingBoxDescent) * scale;
        if (r.left < -.5 || r.right > width + .5) problems.push(`"${word}" runs off the screen in ${name(el)}`);
        for (const [by, overflowY, c] of clips) {
          if (r.left < c.left - 1 || r.right > c.right + 1) problems.push(`"${word}" is cropped at the side by ${Math.ceil(Math.max(c.left - r.left, r.right - c.right))}px in ${name(by)}`);
          if (overflowY === 'hidden' && (top < c.top - 1 || bottom > c.bottom + 1)) problems.push(`"${word}" is cropped in height by ${Math.round(Math.max(c.top - top, bottom - c.bottom))}px in ${name(by)}`);
        }
      }
    }
  }
  // Placeholders and lists do not report their own overflow, so measure their words.
  for (const el of root.querySelectorAll('[placeholder]:not(textarea, .people *), select')) {
    if (!el.checkVisibility()) continue;
    const css = getComputedStyle(el);
    const ruler = document.createElement('span');
    ruler.textContent = el.matches('select') ? el.options[0].textContent : el.placeholder;
    Object.assign(ruler.style, { font: css.font, fontStretch: css.fontStretch, fontSize: getComputedStyle(el, '::placeholder').fontSize || css.fontSize, position: 'absolute', whiteSpace: 'nowrap', visibility: 'hidden' });
    ruler.style.setProperty('-webkit-text-size-adjust', 'none'); // the font above is already enlarged
    el.parentElement.append(ruler);
    const has = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - (el.matches('select') ? 18 : 0);
    if (ruler.offsetWidth > has + 1) problems.push(`"${ruler.textContent}" is cropped in its field: needs ${ruler.offsetWidth}px, has ${Math.round(has)}px`);
    ruler.remove();
  }
  return [...new Set(problems)];
}

/** Runs in the page. Everything a person can read or hear on this screen, except names and the names of the languages. */
export function findWords() {
  const root = document.querySelector('dialog[open]') ?? document.querySelector('#app');
  const names = '.dir b, .name b, .me, dd, .pairs span, option[value^=p], .people b.field, .history b, button[lang]';
  const whole = '#tally, .dir small'; // a sentence made of several nodes, or a word with a name in it
  const words = [document.querySelector('#live').textContent, ...[...root.querySelectorAll(whole)].map((el) => el.textContent)];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest(`${names}, ${whole}`)) words.push(walk.currentNode.data);
  for (const el of root.querySelectorAll('[aria-label], [placeholder], [title]')) {
    words.push(el.getAttribute('aria-label') ?? '', el.title);
    if (!el.matches('textarea, .people .field')) words.push(el.getAttribute('placeholder') ?? ''); // those two show names
  }
  return [...new Set(words.map((w) => w.trim()).filter((w) => /\p{L}/u.test(w)))];
}

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const forms = (lang) => Object.values(TEXT)
  .flatMap((entry) => (typeof entry[lang] === 'string' ? [entry[lang]] : Object.values(entry[lang])))
  .map((text) => new RegExp(`^${text.split(/\{\w+\}/).map(literal).join('.+?')}$`));
const LIST = { en: forms('en'), fr: forms('fr') };
/** Words that are not in this language's list. Short facts are joined by commas and sentences by spaces, so look at the parts too. */
export function foreign(words, lang) {
  const known = (w) => ['Picklematcher', 'A'].includes(w) || LIST[lang].some((form) => form.test(w) || form.test(w.replace(/\.$/, '')));
  return words.filter((w) => !known(w) && !w.split(', ').every(known) && !w.split(/(?<=\.) /).every(known));
}
