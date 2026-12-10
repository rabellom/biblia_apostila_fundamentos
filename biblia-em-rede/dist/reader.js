import { labelPassage } from './scripture.js';
import { wordTokens } from './word-alignment.js';

export function element(tag, className = '', content = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

export function appendJesusWords(node, text, offset, ranges) {
  if (!ranges?.length) { node.append(text); return; }
  const tokens = wordTokens(text);
  const spans = ranges.map(([from, to]) => [Math.max(0, from - offset), Math.min(tokens.length, to - offset)])
    .filter(([from, to]) => to > from);
  let cursor = 0;
  for (const [from, to] of spans) {
    const first = tokens[from];
    const last = tokens[to - 1];
    const start = Math.max(cursor, first.index);
    const end = last.index + last[0].length;
    if (end <= start) continue;
    if (start > cursor) node.append(text.slice(cursor, start));
    node.append(element('span', 'jesus-words', text.slice(start, end)));
    cursor = end;
  }
  if (cursor < text.length) node.append(text.slice(cursor));
}

export function wordsGrid(words, inline = false, passage = '') {
  const grid = element('div', inline ? 'original-inline' : 'word-grid');
  grid.dataset.originalPassage = passage;
  grid.dir = words[0]?.[4] === 1 ? 'ltr' : 'rtl';
  if (inline) grid.setAttribute('aria-label', 'Palavras originais');
  const featured = new Set(['G3056', 'G26', 'H430', 'H3068']);
  for (const [index, [form, transliteration, gloss, codes]] of words.entries()) {
    const code = codes.find((item) => Number(item.slice(1).replace(/[a-z]$/, '')) < 9000) || codes[0];
    const base = code?.replace(/[a-z]$/, '');
    const button = element('button', `word-chip${featured.has(base) ? ' featured' : ''}`);
    button.type = 'button';
    button.dataset.originalIndex = index;
    button.title = [transliteration, gloss].filter(Boolean).join(' · ');
    button.disabled = !code;
    button.append(element('bdi', '', form));
    if (code) {
      button.dataset.strong = code;
      button.setAttribute('aria-label', `${form}, Strong ${code}`);
      button.append(element('small', '', base));
    }
    grid.append(button);
  }
  return grid;
}

function formatSpeech(text, explicitCitation, beginSpeech) {
  const pieces = [];
  let kind = 'current';
  const speechCue = /\b(?:disse(?:-lhe[s]?)?|dizendo|respondeu(?:-lhe[s]?)?|perguntou(?:-lhe[s]?)?|perguntaram(?:-lhe[s]?)?|exclamou|clamou|ordenou|replicou|acrescentou|afirmou|declarou)\b[^:;.!?]{0,60}:\s*/iu;
  const citationCue = /(?:está escrito|estava escrito|(?:como )?diz a escritura|escritura diz)[^:;.!?]{0,34}:\s*/iu;
  if (!/[“”‘’]/.test(text)) {
    const citation = text.match(citationCue);
    if (citation) {
      const end = citation.index + citation[0].length;
      const tail = text.slice(end).trim();
      if (tail) return [...formatSpeech(text.slice(0, end), false, beginSpeech), ['citation', tail]];
    }
    const first = speechCue.exec(text);
    if (first) {
      const end = first.index + first[0].length;
      const tail = text.slice(end).trim();
      if (tail) return [[beginSpeech ? 'dialogue' : 'current', `${beginSpeech ? '— ' : ''}${text.slice(0, end).trim()}`], ['dialogue', `— ${tail}`]];
    }
  }
  const hasNested = text.includes('‘') && text.includes('’');
  const nestedCitation = explicitCitation && hasNested;
  const outerCitation = explicitCitation && !nestedCitation && /[“”]/.test(text) &&
    (!/\b(?:disse|respondeu|perguntou|dizendo)\b[^“”]{0,22}“/iu.test(text) || /\b(?:profeta|escrito|escritura)\b/iu.test(text));

  if (beginSpeech && !text.startsWith('“')) {
    kind = 'dialogue';
    pieces.push([kind, '— ']);
  }

  for (const piece of text.split(/([“”‘’])/u)) {
    if (piece === '“') {
      kind = outerCitation ? 'citation' : 'dialogue';
      if (kind === 'dialogue') pieces.push([kind, '— ']);
    } else if (piece === '”') {
      kind = 'continuation';
    } else if (piece === '‘' && hasNested) {
      kind = nestedCitation ? 'citation' : 'dialogue';
      if (!nestedCitation) pieces.push([kind, '— ']);
    } else if (piece === '’' && hasNested) {
      kind = 'continuation';
    } else if (piece) {
      if (/^[,.;:!?]/.test(piece) && kind === 'continuation' && pieces.length) {
        pieces.at(-1)[1] += piece[0];
        if (piece.slice(1).trim()) pieces.push([kind, piece.slice(1)]);
      } else {
        const previous = pieces.at(-1);
        if (previous?.[0] === kind) previous[1] += piece;
        else pieces.push([kind, piece]);
      }
    }
  }
  if (explicitCitation && !/[“”‘’]/.test(text)) return [['citation', text]];
  return pieces.map(([type, value]) => [type, value.trim().replace(/\s+—$/, '')]).filter(([, value]) => value && value !== '—');
}

function chapterContent(rows, book, chapter, selected, renderOriginal, interactive = true) {
  const result = document.createDocumentFragment();
  let paragraph;
  let previousVerse;
  let speech = false;
  const wordStarts = new Map();
  const redWords = new Map(rows.filter((row) => row[5]?.length).map((row) => [row[1], row[5]]));
  const startParagraph = (type) => {
    paragraph = element(type === 'citation' ? 'blockquote' : 'p', type);
    result.append(paragraph);
  };

  for (const [index, [style, verse, text, flags, rangeEnd]] of rows.entries()) {
    if (style === 'heading' || style === 'break') {
      result.append(element(style === 'heading' ? 'h2' : 'div', style === 'break' ? 'section-break' : '', style === 'heading' ? text : ''));
      paragraph = null;
      continue;
    }
    if (!verse) continue;
    const passage = `${book}.${chapter}.${verse}`;
    const end = rangeEnd ? `${book}.${chapter}.${rangeEnd}` : '';
    const poetry = style.startsWith('q');
    if (!paragraph || flags.includes('b') || poetry) startParagraph(poetry ? `poetry poetry-${style.slice(1) || '1'}` : 'prose');
    const initialQuote = index < 4 && !previousVerse && rows.slice(index).map((row) => row[2]).join(' ').match(/[“”]/)?.[0] === '”';
    const pieces = formatSpeech(text, flags.includes('c'), initialQuote || flags.includes('d') && (!speech || flags.includes('b')));
    if (flags.includes('d') || pieces.some(([kind]) => kind === 'dialogue')) speech = true;
    if (text.endsWith('”') || /”[.!?,]$/.test(text)) speech = false;
    for (const [part, [kind, content]] of pieces.entries()) {
      if (kind === 'citation' || kind === 'dialogue' && !poetry || kind === 'continuation') {
        if (!paragraph.textContent && kind !== 'continuation') paragraph.remove();
        startParagraph(kind === 'continuation' ? 'continuation' : kind);
      }
      const isFirst = part === 0 && flags.includes('v');
      const isSelected = passage === selected || end && selected.startsWith(`${book}.${chapter}.`) && Number(selected.split('.')[2]) >= Number(verse) && Number(selected.split('.')[2]) <= Number(rangeEnd);
      const span = element('span', `verse${isSelected ? ' selected' : ''}`);
      span.dataset.verse = passage;
      const wordStart = wordStarts.get(passage) || 0;
      span.dataset.wordStart = wordStart;
      wordStarts.set(passage, wordStart + wordTokens(content).length);
      if (rangeEnd) span.dataset.rangeEnd = rangeEnd;
      if (isFirst && interactive) {
        span.id = passage;
        span.tabIndex = 0;
        span.setAttribute('role', 'button');
        span.setAttribute('aria-label', `${labelPassage(passage)}. ${content}`);
        span.setAttribute('aria-pressed', String(Boolean(isSelected)));
      }
      if (isFirst) span.append(element('sup', 'verse-number', rangeEnd ? `${verse}–${rangeEnd}` : verse));
      appendJesusWords(span, content, wordStart, redWords.get(verse));
      if (paragraph.textContent && !/^\p{P}/u.test(content)) paragraph.append(' ');
      paragraph.append(span);
      if (kind === 'citation') paragraph = null;
      if (!paragraph && part < pieces.length - 1) startParagraph(poetry ? 'poetry poetry-2' : 'continuation');
    }
    const following = rows[index + 1];
    if (renderOriginal && (!following || following[1] !== verse || following[3].includes('v'))) {
      const grid = renderOriginal(passage);
      if (grid) {
        result.append(grid);
        paragraph = null;
      }
    }
    previousVerse = verse;
  }
  if (!previousVerse) result.append(element('p', 'load-message', 'Texto indisponível neste capítulo.'));
  return result;
}

const originalObservers = new WeakMap();

export function passageReading(chapters, [book, startChapter, startVerse, endChapter, endVerse]) {
  const fragment = document.createDocumentFragment();
  for (let chapter = startChapter; chapter <= endChapter; chapter += 1) {
    const first = chapter === startChapter ? startVerse : 1;
    const last = chapter === endChapter ? endVerse : Infinity;
    const rows = (chapters[chapter] || []).filter(([, verse, , , rangeEnd]) => verse && verse <= last && (rangeEnd || verse) >= first);
    if (rows.length) fragment.append(chapterContent(rows, book, chapter, '', null, false));
  }
  return fragment;
}

export function showReading(container, chapters, book, visibleChapters, selected, original) {
  originalObservers.get(container)?.disconnect();
  const lazy = visibleChapters.length > 1;
  const slots = new Map();
  const renderOriginal = original ? (passage) => {
    const words = original[passage];
    if (!words?.length) return null;
    if (!lazy) return wordsGrid(words, true, passage);
    const slot = element('div', 'pending-original');
    slots.set(slot, { words, passage });
    return slot;
  } : null;
  const fragment = document.createDocumentFragment();
  for (const chapter of visibleChapters) {
    fragment.append(chapterContent(chapters[chapter] || [], book, chapter, selected, renderOriginal));
  }
  container.replaceChildren(fragment);
  if (slots.size) {
    const originalObserver = new IntersectionObserver((entries, observer) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        const { words, passage } = slots.get(target);
        target.replaceWith(wordsGrid(words, true, passage));
        slots.delete(target);
      }
      container.dispatchEvent(new Event('original-ready'));
    }, { rootMargin: '320px 0px' });
    for (const slot of slots.keys()) originalObserver.observe(slot);
    originalObservers.set(container, originalObserver);
  }
}
