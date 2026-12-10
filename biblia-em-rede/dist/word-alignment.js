import { normalize, readData } from './scripture.js';
import { baseStrong } from './strong.js';

export function wordTokens(text) {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:[-’'][\p{L}\p{M}\p{N}]+)*/gu)];
}

export function wordKey(text) {
  return normalize(text).replace(/’/g, "'");
}

export function alignWordIndex(target, source, index) {
  if (target.length === source.length && target.every((word, i) => word === source[i])) return index;
  const prefix = [new Uint16Array(source.length + 1)];
  for (const word of target.slice(0, index)) {
    const previous = prefix.at(-1);
    const row = new Uint16Array(source.length + 1);
    for (let i = 1; i <= source.length; i++) row[i] = word === source[i - 1] ? previous[i - 1] + 1 : Math.max(previous[i], row[i - 1]);
    prefix.push(row);
  }
  let after = new Uint16Array(source.length + 1);
  for (const word of target.slice(index + 1).reverse()) {
    const row = new Uint16Array(source.length + 1);
    for (let i = source.length - 1; i >= 0; i--) row[i] = word === source[i] ? after[i + 1] + 1 : Math.max(after[i], row[i + 1]);
    after = row;
  }
  const before = prefix.at(-1);
  let bestWithout = 0;
  let bestMatch = 0;
  let matches = [];
  for (let i = 0; i <= source.length; i++) {
    bestWithout = Math.max(bestWithout, before[i] + after[i]);
    if (target[index] !== source[i]) continue;
    const score = before[i] + 1 + after[i + 1];
    if (score > bestMatch) {
      bestMatch = score;
      matches = [i];
    } else if (score === bestMatch) matches.push(i);
  }
  return bestMatch > bestWithout && matches.length === 1 ? matches[0] : -1;
}

export async function wordCorrespondence(passage, translated, index, original) {
  const match = (await readData(`alignment/${passage.split('.')[0]}`))[passage];
  if (!match) return { indices: [], codes: [] };
  const [words, tags] = match;
  const sourceIndex = alignWordIndex(wordTokens(translated).map(([word]) => wordKey(word)), words, index);
  const codes = tags[sourceIndex] || [];
  const indices = new Set();
  for (const code of codes) {
    const occurrences = Object.entries(tags).filter(([, ids]) => ids.includes(code)).map(([position]) => Number(position));
    const candidates = original.flatMap((word, i) => word[3].some((id) => baseStrong(id) === code) ? [i] : []);
    if (occurrences.length === candidates.length) indices.add(candidates[occurrences.indexOf(sourceIndex)]);
  }
  return { indices: [...indices].filter(Number.isInteger), codes };
}

export function wordFromRange(node, offset, endNode = node, endOffset = offset) {
  if (node !== endNode || node.nodeType !== Node.TEXT_NODE || node.parentElement?.closest('.verse-number')) return null;
  const span = node.parentElement?.closest('.verse');
  if (!span) return null;
  let preceding = Number(span.dataset.wordStart);
  for (const child of span.childNodes) {
    if (child === node || child.contains(node)) break;
    if (child.nodeType !== Node.ELEMENT_NODE || !child.matches('.verse-number')) preceding += wordTokens(child.textContent).length;
  }
  const tokens = wordTokens(node.textContent);
  let index = tokens.findIndex((token) => token.index <= offset && token.index + token[0].length >= endOffset &&
    (offset < token.index + token[0].length || endOffset === offset && offset === token.index + token[0].length));
  if (index === -1 && endOffset === offset) index = tokens.findIndex((token) => token.index === offset + 1);
  if (index < 0) return null;
  const token = tokens[index];
  const range = new Range();
  range.setStart(node, token.index);
  range.setEnd(node, token.index + token[0].length);
  return { passage: span.dataset.verse, index: preceding + index, text: token[0], range };
}
