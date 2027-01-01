// Turning pasted text and files into a list of names. Pure functions, no DOM.
import { parseNames } from './engine.js';

/** "Jo Anne", "jo anne" and " JoAnne" are the same person. */
export const sameName = (name) => name.normalize('NFC').replace(/\s+/g, '').toLowerCase();

/** A first row that titles the column, in English or French. */
const HEADING = /^((first|full|player|last)?[ _-]*(names?|players?)|(pr[ée])?noms?( (complets?|de famille|et pr[ée]noms?|des? joueu(r|se)s?))?|joueu(r|se)s?)$/i;

/** First cell of a line from a spreadsheet, with or without quotes. */
function firstCell(line, separator) {
  const quoted = line.match(/^\s*"((?:[^"]|"")*)"/);
  return quoted ? quoted[1].replace(/""/g, '"').replace(/[,;]+/g, ' ').replace(/\s+/g, ' ') : line.split(separator)[0];
}

/** Names from a file: one per line, or the first column of a table. */
export function namesFromFile(text) {
  const lines = text.replace(/^\ufeff/, '').split(/\r\n|\r|\n/).filter((l) => l.trim());
  // A single line is a list written across, not a table with one row.
  if (lines.length === 1 && !lines[0].includes('"')) return parseNames(lines[0].replace(/\t/g, ','));
  const cells = lines.map((l) => firstCell(l, /[,;\t]/)).flatMap((c) => parseNames(c));
  return HEADING.test((cells[0] ?? '').normalize('NFC')) ? cells.slice(1) : cells;
}

/** Names from pasted text. Cells copied from a spreadsheet are separated by tabs: keep the first. */
export const namesFromPaste = (text) => (text.includes('\t') ? namesFromFile(text) : parseNames(text));

/** Phones save UTF-8. Spreadsheets on a computer may save UTF-16 or the older Windows encoding. */
export function decode(buffer) {
  const [a, b] = new Uint8Array(buffer);
  if (a === 0xff && b === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (a === 0xfe && b === 0xff) return new TextDecoder('utf-16be').decode(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/** Split incoming names into new ones and ones already there, counting each person once. */
export function compare(existing, incoming) {
  const seen = new Set(existing.map(sameName));
  const fresh = [];
  for (const name of incoming) {
    const k = sameName(name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    fresh.push(name);
  }
  return { fresh, known: incoming.length - fresh.length };
}
