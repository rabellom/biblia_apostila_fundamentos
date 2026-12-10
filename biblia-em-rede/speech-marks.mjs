import { wordKey, wordTokens } from './dist/word-alignment.js';

export function spokenRanges(markedText) {
  const ranges = [];
  let words = 0;
  let start = null;
  for (const fragment of markedText.split(/([\uE000\uE001])/u)) {
    if (fragment === '\uE000') start = words;
    else if (fragment === '\uE001') {
      if (start !== null && words > start) ranges.push([start, words]);
      start = null;
    } else words += wordTokens(fragment).length;
  }
  return ranges;
}

function matchingWords(source, target) {
  const lengths = Array.from({ length: source.length + 1 }, () => new Uint16Array(target.length + 1));
  for (let i = source.length - 1; i >= 0; i--) {
    for (let j = target.length - 1; j >= 0; j--) {
      lengths[i][j] = source[i] === target[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const matches = [[-1, -1]];
  for (let i = 0, j = 0; i < source.length && j < target.length;) {
    if (source[i] === target[j]) matches.push([i++, j++]);
    else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++;
    else j++;
  }
  matches.push([source.length, target.length]);
  return matches;
}

export function transferSpeech(sourceText, sourceRanges, targetText) {
  const source = wordTokens(sourceText).map(([word]) => wordKey(word));
  const target = wordTokens(targetText);
  if (!source.length || !target.length) return [];
  if (sourceRanges.length === 1 && sourceRanges[0][0] === 0 && sourceRanges[0][1] === source.length) return [[0, target.length]];
  if (source.length === target.length && source.every((word, index) => word === wordKey(target[index][0]))) return sourceRanges;

  const matches = matchingWords(source, target.map(([word]) => wordKey(word)));
  const boundary = (position, opening) => {
    if (position === 0) return 0;
    if (position === source.length) return target.length;
    const after = matches.findIndex(([index]) => index >= position);
    const [beforeSource, beforeTarget] = matches[after - 1];
    const [afterSource, afterTarget] = matches[after];
    const first = beforeTarget + 1;
    const fraction = (position - beforeSource - 1) / Math.max(1, afterSource - beforeSource - 1);
    const expected = first + (afterTarget - first) * fraction;
    let closest = null;
    let best = -Infinity;
    for (let index = first; index <= afterTarget; index++) {
      const previous = target[index - 1];
      const gap = targetText.slice(previous ? previous.index + previous[0].length : 0, target[index]?.index ?? targetText.length);
      const quote = opening ? /[“‘—]/u.test(gap) : /[”’]/u.test(gap);
      const suggestsSpeech = opening ? /:/u.test(gap) : /[.!?]/u.test(gap);
      if (matches.length === 2 && !quote && !suggestsSpeech) continue;
      const score = Number(quote) * 4 + Number(suggestsSpeech) * 2 - Math.abs(index - expected) * .35;
      if (score > best) { best = score; closest = index; }
    }
    return closest;
  };
  const ranges = sourceRanges.map(([start, end]) => [boundary(start, true), boundary(end, false)])
    .filter(([start, end]) => start !== null && end !== null && end > start);
  // Some translations place the speaker attribution inside a line of dialogue.
  const aside = targetText.match(/^([^,:;.!?]+),\s*(?:disse-lhe|respondeu-lhe|replicou-lhe)\s+Jesus\s*[,;:]/iu);
  if (aside && ranges[0]?.[0] === wordTokens(aside[0]).length && !/ndo\b/iu.test(aside[1])) {
    ranges.unshift([0, wordTokens(aside[1]).length]);
  }
  return ranges;
}

export function markBookSpeech(chapters, reference = null) {
  const perChapter = {};
  for (const [chapter, rows] of Object.entries(chapters)) {
    const verses = {};
    for (const row of rows) {
      const [style, verse, text, , , ranges] = row;
      if (!verse || style === 'heading' || style === 'break') continue;
      const entry = verses[verse] ||= { first: row, text: '', words: 0, ranges: [] };
      entry.text = `${entry.text} ${text}`.trim();
      if (ranges) {
        for (const [start, end] of ranges) {
          const previous = entry.ranges.at(-1);
          if (previous?.[1] === start + entry.words) previous[1] = end + entry.words;
          else entry.ranges.push([start + entry.words, end + entry.words]);
        }
        row.pop();
        if (row[4] === undefined) row.pop();
      }
      entry.words += wordTokens(text).length;
    }
    for (const [verse, entry] of Object.entries(verses)) {
      const source = reference?.[chapter]?.[verse];
      const ranges = source ? transferSpeech(source.text, source.ranges, entry.text) : entry.ranges;
      if (!ranges.length) continue;
      entry.first[5] = ranges;
      if (!reference) (perChapter[chapter] ||= {})[verse] = { text: entry.text, ranges };
    }
  }
  return perChapter;
}
