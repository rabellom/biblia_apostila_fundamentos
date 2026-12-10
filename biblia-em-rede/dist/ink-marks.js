import { wordTokens } from './word-alignment.js';

export function subranges(article, mark) {
  const [start, end] = [mark.start, mark.end];
  const output = [];
  const [book, chapter] = start.passage.split('.');
  for (let verse = Number(start.passage.split('.')[2]); verse <= Number(end.passage.split('.')[2]); verse++) {
    const passage = `${book}.${chapter}.${verse}`;
    for (const span of article.querySelectorAll(`.verse[data-verse="${passage}"]`)) {
      let offset = Number(span.dataset.wordStart);
      const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT, {
        acceptNode(node) { return node.parentElement.closest('.verse-number') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; },
      });
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const words = wordTokens(node.textContent);
        const first = passage === start.passage ? Math.max(0, start.index - offset) : 0;
        const last = passage === end.passage ? Math.min(words.length - 1, end.index - offset) : words.length - 1;
        if (first <= last) {
          const range = document.createRange();
          range.setStart(node, words[first].index);
          range.setEnd(node, words[last].index + words[last][0].length);
          output.push(range);
        }
        offset += words.length;
      }
    }
  }
  return output;
}

export function textMarkColor(mark) {
  const hex = /^#[0-9a-f]{6}$/i.test(mark.color) ? mark.color : '#efc247';
  const opacity = Math.min(1, Math.max(.08, Number(mark.opacity) || .4));
  const rgb = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
  return `rgba(${rgb.join(', ')}, ${opacity})`;
}

const registered = new Map();

export function showTextMarks(article, marks, name) {
  if (!globalThis.CSS?.highlights || typeof Highlight !== 'function') return;
  const styleId = `${name}-text-marks`;
  let style = document.getElementById(styleId);
  if (!style) {
    style = document.createElement('style');
    style.id = styleId;
    document.head.append(style);
  }
  for (const key of registered.get(name) || []) CSS.highlights.delete(key);
  const groups = new Map();
  for (const mark of marks) {
    const color = textMarkColor(mark);
    const ranges = groups.get(color) || [];
    ranges.push(...subranges(article, mark));
    groups.set(color, ranges);
  }
  const names = [];
  style.textContent = [...groups].map(([color, ranges], index) => {
    const key = `${name}-${index}`;
    const highlight = new Highlight(...ranges);
    highlight.priority = -1;
    CSS.highlights.set(key, highlight);
    names.push(key);
    return `::highlight(${key}) { background-color: ${color}; }`;
  }).join('\n');
  registered.set(name, names);
}
