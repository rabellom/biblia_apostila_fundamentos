const speedKey = 'biblia-em-rede-speed-v1';
const defaultSpeed = 200;

function countWords(text) {
  return text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length || 0;
}

export function readingCounts(chapters, book) {
  const offsets = new Map();
  const endings = new Map();
  let total = 0;
  for (const [chapter, rows] of Object.entries(chapters)) {
    for (const [type, verse, text] of rows) {
      if (!verse || type === 'heading' || type === 'break') continue;
      const id = `${book}.${chapter}.${verse}`;
      if (!offsets.has(id)) offsets.set(id, { chapter, position: total });
      total += countWords(text);
    }
    endings.set(chapter, total);
  }
  return { offsets, endings, total };
}

export function formatReadingTime(words, speed) {
  if (words <= 0) return 'Fim';
  if (words < speed) return '< 1 min';
  const minutes = Math.ceil(words / speed);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} h ${remainder} min` : `${hours} h`;
}

function readSpeed() {
  try {
    const saved = Number(localStorage.getItem(speedKey));
    if (saved >= 75 && saved <= 450) return saved;
  } catch {}
  return defaultSpeed;
}

export function createReadingTime({ article, footer, chapterTime, bookTime, canMeasure }) {
  let speed = readSpeed();
  let anchors = [];
  let counts;
  let lastSample;
  let frame = 0;

  function position() {
    if (!anchors.length || !article.getClientRects().length) return null;
    const header = document.querySelector('.app-bar').getBoundingClientRect().bottom;
    const guide = header + Math.min(100, window.innerHeight * .15);
    let low = 0;
    let high = anchors.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (anchors[middle].getBoundingClientRect().top <= guide) low = middle;
      else high = middle - 1;
    }
    const node = anchors[low];
    const offset = counts.offsets.get(node.id);
    const next = anchors[low + 1];
    const start = node.getBoundingClientRect().top;
    const end = next?.getBoundingClientRect().top ?? article.getBoundingClientRect().bottom;
    const finish = next ? counts.offsets.get(next.id).position : counts.endings.get(offset.chapter);
    const ratio = end > start ? Math.max(0, Math.min(1, (guide - start) / (end - start))) : 0;
    return { passage: node.id, chapter: offset.chapter, words: Math.floor(offset.position + (finish - offset.position) * ratio) };
  }

  function update(measure) {
    const value = position();
    if (!value) return;
    const now = performance.now();
    const sample = { words: value.words, now };
    if (!measure || !canMeasure() || !lastSample) {
      lastSample = sample;
    } else {
      const distance = value.words - lastSample.words;
      const seconds = (now - lastSample.now) / 1000;
      if (distance < -20 || distance > 255 || seconds > 90) {
        lastSample = sample;
      } else if (distance >= 24 && seconds >= 7) {
        const observed = 60 * distance / seconds;
        if (observed >= 75 && observed <= 450) {
          speed = Math.round(speed * .75 + observed * .25);
          try { localStorage.setItem(speedKey, String(speed)); } catch {}
        }
        lastSample = sample;
      }
    }
    const chapter = formatReadingTime(counts.endings.get(value.chapter) - value.words, speed);
    const book = formatReadingTime(counts.total - value.words, speed);
    if (chapterTime.textContent !== chapter) chapterTime.textContent = chapter;
    if (bookTime.textContent !== book) bookTime.textContent = book;
    footer.hidden = false;
  }

  function refresh() { update(false); }
  window.addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('scroll', () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; update(true); });
  }, { passive: true });

  return {
    load(chapters, book) {
      counts = readingCounts(chapters, book);
      anchors = [...article.querySelectorAll('.verse[id]')].filter((anchor) => counts.offsets.has(anchor.id));
      lastSample = null;
      footer.hidden = !anchors.length;
    },
    clear() {
      anchors = [];
      footer.hidden = true;
    },
    refresh,
    currentPassage() { return position()?.passage; },
  };
}
