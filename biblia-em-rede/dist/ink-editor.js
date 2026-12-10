import { editions, labelPassage } from './scripture.js';
import { showReading } from './reader.js';
import { wordFromRange } from './word-alignment.js';
import { getInkBook, getInkPage, writeInkPage } from './ink-storage.js';
import { inkTools, paintStroke, strokeBounds, touchesStroke } from './ink-brushes.js';
import { showTextMarks, subranges, textMarkColor } from './ink-marks.js';

const id = (name) => document.getElementById(name);
const markOrder = (first, next) => Number(first.passage.split('.')[2]) - Number(next.passage.split('.')[2]) || first.index - next.index;
const textMarksAvailable = () => Boolean(globalThis.CSS?.highlights && typeof Highlight === 'function');
const compact = (number) => Math.round(number * 10) / 10;

export function createInkEditor({ mainText, notify, nativeApp }) {
  const dialog = id('ink-editor');
  const viewport = id('ink-viewport');
  const paper = id('ink-paper');
  const space = id('ink-space');
  const article = id('ink-text');
  const canvas = id('ink-canvas');
  const ctx = canvas.getContext('2d');
  const toolInput = id('ink-tool');
  const colorInput = id('ink-color');
  const widthInput = id('ink-width');
  const opacityInput = id('ink-opacity');
  let active;
  let page;
  let scale = 1;
  let frame = 0;
  let drawing;
  let undo = [];
  let redo = [];
  let openVersion = 0;
  let mainVersion = 0;
  let pending = Promise.resolve();
  let profiles = {};
  try { profiles = JSON.parse(localStorage.getItem('verbo-ink-tools') || '{}') || {}; } catch {}

  function snapshot() { return { strokes: page.strokes, marks: page.marks }; }

  function save() {
    const record = page;
    id('ink-status').textContent = 'Salvando…';
    pending = pending.catch(() => {}).then(() => writeInkPage(record));
    pending.then(() => {
      if (page === record) id('ink-status').textContent = 'Salvo neste aparelho';
      refreshMain(record.edition, record.book.split('.')[1]);
    }).catch(() => {
      if (page === record) id('ink-status').textContent = 'Falha ao salvar';
      notify('O armazenamento de anotações está indisponível.');
    });
  }

  function markOnPaper() {
    showTextMarks(article, page?.marks || [], 'ink-paper');
    redraw();
  }

  function updateButtons() {
    const tool = toolInput.value;
    const options = Boolean(inkTools[tool]);
    viewport.dataset.tool = tool;
    colorInput.disabled = opacityInput.disabled = !options;
    widthInput.disabled = !options || tool === 'text';
    id('ink-move').setAttribute('aria-pressed', String(tool === 'move'));
    id('ink-undo').disabled = !undo.length;
    id('ink-redo').disabled = !redo.length;
    id('ink-format').disabled = !page || Boolean(page.locked);
    id('ink-lock').disabled = !page || Boolean(page.locked);
    id('ink-lock').textContent = page?.locked ? 'Layout travado' : 'Travar layout';
    id('ink-width-value').value = `${Number(widthInput.value)} px`;
    id('ink-opacity-value').value = `${Number(opacityInput.value)}%`;
  }

  function chooseTool(tool) {
    toolInput.value = tool;
    const defaults = inkTools[tool];
    if (defaults) {
      const saved = profiles[tool];
      const dark = document.documentElement.dataset.theme === 'dark';
      colorInput.value = saved?.color || (dark && defaults.darkColor) || defaults.color;
      widthInput.value = saved?.width ?? defaults.width;
      opacityInput.value = saved?.opacity ?? defaults.opacity * 100;
    }
    updateButtons();
  }

  function rememberTool(event) {
    const property = event.target === colorInput ? 'color' : event.target === widthInput ? 'width' : 'opacity';
    const selected = toolInput.value;
    if (!inkTools[selected]) return;
    profiles[selected] = { ...profiles[selected], [property]: event.target.value };
    try { localStorage.setItem('verbo-ink-tools', JSON.stringify(profiles)); } catch {}
    updateButtons();
  }

  function configureWidth() {
    if (!page || !dialog.open) return;
    paper.style.width = `${page.layout.width}px`;
    scale = Math.min(1, (viewport.clientWidth - 16) / page.layout.width);
    paper.style.transform = `scale(${scale})`;
    space.style.width = `${page.layout.width * scale}px`;
    space.style.height = `${paper.offsetHeight * scale}px`;
    redraw();
  }

  function showPaper() {
    const { width, size, numbers, headings } = page.layout;
    paper.style.width = `${width}px`;
    paper.style.setProperty('--reader-size', `${size}px`);
    paper.classList.toggle('ink-hide-numbers', !numbers);
    paper.classList.toggle('ink-hide-headings', !headings);
    showReading(article, { [active.chapter]: page.rows }, active.book, [active.chapter], '', null);
    for (const verse of article.querySelectorAll('.verse[id]')) {
      verse.removeAttribute('id');
      verse.removeAttribute('role');
      verse.removeAttribute('tabindex');
      verse.removeAttribute('aria-pressed');
    }
    configureWidth();
    markOnPaper();
  }

  function redraw() {
    if (frame || !dialog.open) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!page || !dialog.open) return;
      const view = canvas.getBoundingClientRect();
      const origin = paper.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 3);
      const width = Math.round(view.width * dpr);
      const height = Math.round(view.height * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, view.width, view.height);
      const preview = drawing?.mark ? [...page.marks, drawing.mark] : page.marks;
      const highlights = textMarksAvailable() ? (drawing?.mark ? [drawing.mark] : []) : preview;
      for (const mark of highlights) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = textMarkColor(mark);
        for (const range of subranges(article, mark)) for (const rect of range.getClientRects()) {
          const y = rect.top - view.top;
          if (y + rect.height > 0 && y < view.height) ctx.fillRect(rect.left - view.left, y, rect.width, rect.height);
        }
      }
      ctx.translate(origin.left - view.left, origin.top - view.top);
      ctx.scale(scale, scale);
      const top = (view.top - origin.top) / scale;
      const bottom = top + view.height / scale;
      for (const stroke of page.strokes) {
        if (stroke.bounds[0] - stroke.width <= bottom && stroke.bounds[1] + stroke.width >= top) paintStroke(ctx, stroke);
      }
      if (drawing?.stroke) paintStroke(ctx, drawing.stroke);
      ctx.globalAlpha = 1;
    });
  }

  function resetHistory() { undo = []; redo = []; }

  function commit(previous, lock = false) {
    undo.push(previous);
    if (undo.length > 50) undo.shift();
    redo = [];
    page = { ...page, locked: page.locked || lock };
    markOnPaper();
    updateButtons();
    save();
  }

  function history(from, to) {
    const version = from.pop();
    if (!version) return;
    to.push(snapshot());
    page = { ...page, ...version };
    markOnPaper();
    updateButtons();
    save();
  }

  function pointAt(event) {
    const bounds = paper.getBoundingClientRect();
    const x = Math.max(1, Math.min(page.layout.width - 1, (event.clientX - bounds.left) / scale));
    const y = Math.max(1, Math.min(paper.offsetHeight - 1, (event.clientY - bounds.top) / scale));
    const pressure = event.pointerType === 'pen' && event.pressure > 0 ? Math.min(1, event.pressure) : .5;
    return [compact(x), compact(y), Math.round(pressure * 100) / 100];
  }

  function wordAt(event) {
    const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY);
    const range = !caret ? document.caretRangeFromPoint?.(event.clientX, event.clientY) : null;
    const node = caret?.offsetNode || range?.startContainer;
    if (!node || !article.contains(node)) return null;
    const word = wordFromRange(node, caret?.offset ?? range.startOffset);
    if (!word) return null;
    return { passage: word.passage, index: word.index };
  }

  function erase(event) {
    const point = pointAt(event);
    const stroke = [...page.strokes].reverse().find((entry) => touchesStroke(point, entry));
    if (stroke) {
      page = { ...page, strokes: page.strokes.filter((entry) => entry !== stroke) };
      return;
    }
    const word = wordAt(event);
    if (!word) return;
    page = { ...page, marks: page.marks.filter((mark) => markOrder(mark.start, word) > 0 || markOrder(word, mark.end) > 0) };
    markOnPaper();
  }

  viewport.addEventListener('pointerdown', (event) => {
    const tool = toolInput.value;
    if (!page || drawing || tool === 'move' || event.button !== 0 || !paper.contains(event.target)) return;
    event.preventDefault();
    if (id('ink-only-pen').checked && event.pointerType !== 'pen') return;
    viewport.setPointerCapture(event.pointerId);
    drawing = { id: event.pointerId, tool, before: snapshot() };
    const options = { color: colorInput.value, width: Number(widthInput.value), opacity: Number(opacityInput.value) / 100 };
    if (tool === 'erase') erase(event);
    else if (tool === 'text') {
      drawing.start = wordAt(event);
      if (drawing.start) drawing.mark = { ...options, start: drawing.start, end: drawing.start };
    } else drawing.stroke = { type: tool, ...options, points: [pointAt(event)] };
    redraw();
  });

  viewport.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drawing?.id) return;
    if (drawing.stroke) {
      const samples = event.getCoalescedEvents?.() || [];
      for (const point of samples.length ? samples : [event]) drawing.stroke.points.push(pointAt(point));
    } else if (drawing.start) {
      const next = wordAt(event);
      if (next) [drawing.mark.start, drawing.mark.end] = [drawing.start, next].sort(markOrder);
    } else if (drawing.tool === 'erase') erase(event);
    redraw();
  });

  function finish(event, cancelled) {
    if (event.pointerId !== drawing?.id) return;
    const { before, stroke, mark, tool } = drawing;
    const start = drawing.start;
    drawing = null;
    if (cancelled) {
      page = { ...page, ...before };
      markOnPaper();
      return;
    }
    if (stroke) {
      const end = pointAt(event);
      if (end[0] !== stroke.points.at(-1)[0] || end[1] !== stroke.points.at(-1)[1]) stroke.points.push(end);
      stroke.bounds = strokeBounds(stroke.points);
      page = { ...page, strokes: [...page.strokes, stroke] };
    } else if (mark) {
      const end = wordAt(event);
      if (end) [mark.start, mark.end] = [start, end].sort(markOrder);
      page = { ...page, marks: [...page.marks, mark] };
    }
    if (stroke || mark || tool === 'erase' && (before.strokes.length !== page.strokes.length || before.marks.length !== page.marks.length)) {
      commit(before, Boolean(stroke));
    } else redraw();
  }

  viewport.addEventListener('pointerup', (event) => finish(event, false));
  viewport.addEventListener('pointercancel', (event) => finish(event, true));
  viewport.addEventListener('lostpointercapture', (event) => finish(event, true));
  viewport.addEventListener('scroll', redraw, { passive: true });
  new ResizeObserver(configureWidth).observe(viewport);
  id('ink-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    openVersion++;
    if (drawing) finish({ pointerId: drawing.id }, true);
    showTextMarks(article, [], 'ink-paper');
  });
  id('ink-only-pen').checked = nativeApp;
  id('ink-move').addEventListener('click', () => chooseTool(toolInput.value === 'move' ? 'ballpoint' : 'move'));
  toolInput.addEventListener('change', () => chooseTool(toolInput.value));
  for (const control of [colorInput, widthInput, opacityInput]) control.addEventListener('input', rememberTool);
  id('ink-undo').addEventListener('click', () => history(undo, redo));
  id('ink-redo').addEventListener('click', () => history(redo, undo));
  id('ink-format').addEventListener('change', (event) => {
    if (!page || page.locked) return;
    page = { ...page, layout: { ...page.layout, width: Number(event.target.value) } };
    configureWidth();
  });
  id('ink-lock').addEventListener('click', () => {
    if (!page || page.locked) return;
    page = { ...page, locked: true };
    updateButtons();
    save();
  });

  async function refreshMain(edition, book) {
    const key = `${edition}.${book}`;
    if (mainText.dataset.inkBook !== key) return;
    const request = ++mainVersion;
    try {
      const pages = await getInkBook(key);
      if (request !== mainVersion || mainText.dataset.inkBook !== key) return;
      showTextMarks(mainText, pages.flatMap((entry) => entry.marks), 'ink-reader');
    } catch {}
  }

  return {
    reader(edition, book) { mainText.dataset.inkBook = `${edition}.${book}`; refreshMain(edition, book); },
    async open({ passage, edition, rows, preferences }) {
      if (dialog.open) return;
      const version = ++openVersion;
      const [book, chapter] = passage.split('.');
      const key = `${edition}.${book}.${chapter}`;
      id('ink-title').textContent = `${labelPassage(`${book}.${chapter}`)} · ${editions[edition].short}`;
      id('ink-status').textContent = 'Abrindo folha…';
      article.replaceChildren();
      page = null;
      resetHistory();
      dialog.showModal();
      updateButtons();
      try {
        await pending.catch(() => {});
        const [saved] = await Promise.all([getInkPage(key), document.fonts.load('400 20px "Verbo Paper"')]);
        if (version !== openVersion || !dialog.open) return;
        active = { book, chapter };
        const autoWidth = Math.round(Math.max(285, Math.min(720, viewport.clientWidth - 16)));
        page = saved || {
          id: key, book: `${edition}.${book}`, edition, rows, locked: false, strokes: [], marks: [],
          layout: { width: autoWidth, size: preferences.size, numbers: preferences.numbers, headings: preferences.headings },
        };
        if (!page.locked) page = { ...page, rows };
        const widthOption = id('ink-width-auto');
        widthOption.value = [360, 510, 660].includes(page.layout.width) ? autoWidth : page.layout.width;
        widthOption.textContent = `Tela (${widthOption.value} px)`;
        id('ink-format').value = page.layout.width;
        id('ink-status').textContent = saved ? 'Salvo neste aparelho' : 'Escolha a largura da folha';
        showPaper();
        const verse = article.querySelector(`.verse[data-verse="${passage}"]`);
        if (verse) viewport.scrollTop += verse.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 80;
        chooseTool('ballpoint');
      } catch {
        id('ink-status').textContent = 'Não foi possível abrir a folha.';
      }
    },
  };
}
