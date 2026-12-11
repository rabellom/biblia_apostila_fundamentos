import { books, bookById, editions, labelPassage, normalize, parsePassage, readData, strongCode, wikiLinks } from './scripture.js';
import { backlinks, noteLinks, readNotebook, resolveLink, saveNote, writeNotebook } from './notebook.js';
import { appendJesusWords, element, showReading, wordsGrid } from './reader.js';
import { createReadingTime } from './reading-time.js';
import { renderIcons } from './icons.js';
import { createGraph } from './graph.js';
import { createStudyGraphView } from './study-graph-view.js';
import { baseStrong, getLexicon, getOriginal, originalEdition } from './strong.js';
import { wordCorrespondence, wordFromRange } from './word-alignment.js';
import { createInkEditor } from './ink-editor.js';
import { createLessons } from './lessons.js';

const $ = (id) => document.getElementById(id);
const notebook = readNotebook();
const state = { view: 'leitura', study: 'strong', graph: 'lessons', editing: null, word: null, match: null };
const preferences = { numbers: true, headings: true, original: false, wholeBook: false, size: 23, theme: 'dark', jesusColor: null };
try { Object.assign(preferences, JSON.parse(localStorage.getItem('biblia-em-rede-reading') || '{}')); } catch {}
const mobile = matchMedia('(max-width: 919px)');
let activeChapter;
let chapterRequest = 0;
let studyRequest = 0;
let graphRequest = 0;
let searchRequest = 0;
let lexiconRequest = 0;
let editionRequest = 0;
let selectionTimer;
let toastTimer;
let searchTimer;

const selectedBook = () => bookById[notebook.passage.split('.')[0]];
const selectedChapter = () => notebook.passage.split('.').slice(0, 2).join('.');
const getIndex = (edition = notebook.edition) => readData(`index/${edition}`);
const nativeApp = location.origin === 'https://appassets.androidplatform.net';
const localReader = nativeApp
  ? document.documentElement.dataset.localEditions === 'true'
  : ['127.0.0.1', 'localhost'].includes(location.hostname);
const editionBooks = (index) => books.filter((book) => index[book.id]);
const ink = createInkEditor({ mainText: $('chapter'), notify: toast, nativeApp });
const lessons = createLessons({ getEdition: () => notebook.edition });
const readingTime = createReadingTime({
  article: $('chapter'), footer: $('reading-progress'), chapterTime: $('chapter-time'), bookTime: $('book-time'),
  canMeasure: () => state.view === 'leitura' && document.visibilityState === 'visible' &&
    !document.querySelector('dialog[open]') && !$('study').classList.contains('open'),
});

function button(text, className, key, value) {
  const result = element('button', className, text);
  result.type = 'button';
  if (key) result.dataset[key] = value;
  return result;
}

function message(text) { return element('p', 'micro study-placeholder', text); }

function toast(text) {
  const status = $('toast');
  status.textContent = text;
  status.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { status.hidden = true; }, 3800);
}

function persist() {
  try { writeNotebook(notebook); } catch { toast('O navegador não conseguiu salvar estas alterações.'); }
}

function rememberPreferences() {
  try { localStorage.setItem('biblia-em-rede-reading', JSON.stringify(preferences)); } catch {}
}

function applyAppearance() {
  const root = document.documentElement;
  const theme = ['light', 'sepia', 'dark'].includes(preferences.theme) ? preferences.theme : 'dark';
  root.dataset.theme = theme;
  const custom = /^#[0-9a-f]{6}$/i.test(preferences.jesusColor) ? preferences.jesusColor : null;
  const colors = getComputedStyle(root);
  if (custom) root.style.setProperty('--jesus-color', custom);
  else root.style.removeProperty('--jesus-color');
  $('jesus-color').value = custom || colors.getPropertyValue('--jesus-default').trim();
  $('reset-jesus-color').hidden = !custom;
  document.querySelector(`input[name="reader-theme"][value="${theme}"]`).checked = true;
  document.querySelector('meta[name="theme-color"]').content = colors.getPropertyValue('--bg').trim();
  graph.refreshTheme();
}

function applyPreferences() {
  $('show-numbers').checked = preferences.numbers;
  $('show-headings').checked = preferences.headings;
  $('show-original').checked = preferences.original;
  $('whole-book').checked = preferences.wholeBook;
  $('font-size').value = preferences.size;
  document.body.classList.toggle('hide-numbers', !preferences.numbers);
  document.body.classList.toggle('hide-headings', !preferences.headings);
  document.documentElement.style.setProperty('--reader-size', `${Number(preferences.size) || 23}px`);
}

function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
  readingTime.refresh();
}

function closeDialogs() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
}

function openStudy() {
  if (mobile.matches) {
    $('study').classList.add('open');
    $('study-close').focus({ preventScroll: true });
    readingTime.refresh();
  }
}

function closeStudy(restoreFocus = false) {
  $('study').classList.remove('open');
  readingTime.refresh();
  if (restoreFocus && mobile.matches) $('study-open').focus({ preventScroll: true });
}

function setView(view, { lesson } = {}) {
  const views = ['leitura', 'estudo', 'grafo', 'notas'];
  if (!views.includes(view)) return;
  const changed = state.view !== view;
  state.view = view;
  $('ink-open').hidden = view !== 'leitura';
  for (const name of views) $(name).hidden = name !== view;
  for (const tab of document.querySelectorAll('.navigation [data-view]')) {
    if (tab.dataset.view === view) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  if (changed) {
    closeStudy();
    window.scrollTo(0, 0);
  }
  if (view === 'grafo') renderGraph();
  if (view === 'notas') renderNotebook();
  if (view === 'estudo') lessons.open(lesson);
  if (view === 'leitura') readingTime.refresh();
}

function updateSelection() {
  const passage = notebook.passage;
  for (const span of $('chapter').querySelectorAll('.verse')) {
    const [book, chapter, verse] = span.dataset.verse.split('.');
    const target = Number(passage.split('.')[2]);
    const selected = span.dataset.verse === passage || Boolean(span.dataset.rangeEnd &&
      passage.startsWith(`${book}.${chapter}.`) && target >= Number(verse) && target <= Number(span.dataset.rangeEnd));
    span.classList.toggle('selected', selected);
    if (span.hasAttribute('aria-pressed')) span.setAttribute('aria-pressed', String(selected));
  }
}

function markCorrespondences() {
  for (const grid of document.querySelectorAll('[data-original-passage]')) {
    const match = grid.dataset.originalPassage === state.word?.passage ? state.match : null;
    for (const token of grid.querySelectorAll('[data-original-index]')) {
      token.classList.toggle('source-match', Boolean(match?.indices.includes(Number(token.dataset.originalIndex))));
    }
  }
}

function setWord(word) {
  state.word = word;
  state.match = null;
  if (word && typeof Highlight === 'function' && CSS.highlights) CSS.highlights.set('verbo-word', new Highlight(word.range));
  else CSS.highlights?.delete('verbo-word');
  markCorrespondences();
}

function updateReaderHeader() {
  const chapterLabel = preferences.wholeBook ? selectedBook().name : labelPassage(selectedChapter());
  const translation = editions[notebook.edition];
  $('chapter-title').textContent = chapterLabel;
  $('passage-label').textContent = chapterLabel;
  $('testament').textContent = selectedBook().testament === 'AT' ? 'ANTIGO TESTAMENTO' : 'NOVO TESTAMENTO';
  $('study-title').textContent = labelPassage(notebook.passage);
  $('study-fab-label').textContent = `Estudar ${labelPassage(notebook.passage)}`;
  $('edition-label').textContent = translation.short;
  $('edition').setAttribute('aria-label', `Tradução atual: ${translation.name}`);
  const previousLabel = preferences.wholeBook ? 'Livro anterior' : 'Capítulo anterior';
  const nextLabel = preferences.wholeBook ? 'Próximo livro' : 'Próximo capítulo';
  for (const [control, label] of [[$('previous'), previousLabel], [$('next'), nextLabel]]) {
    control.setAttribute('aria-label', label);
    control.title = label;
  }
  $('next-bottom-label').textContent = nextLabel;
  $('chapter').setAttribute('aria-label', preferences.wholeBook ? `Livro de ${selectedBook().name}` : 'Texto bíblico');
  const saved = notebook.bookmarks.includes(notebook.passage);
  $('bookmark').setAttribute('aria-pressed', String(saved));
  $('bookmark').setAttribute('aria-label', saved ? 'Remover marcador' : 'Salvar versículo');
}

async function renderChapter({ scroll = false, replace = false } = {}) {
  const request = ++chapterRequest;
  const chapter = $('chapter');
  const [book, number] = notebook.passage.split('.');
  const edition = notebook.edition;
  const key = `${edition}.${book}.${preferences.wholeBook ? 'all' : number}.${preferences.original}`;
  updateReaderHeader();
  if (replace || activeChapter !== key) {
    chapter.setAttribute('aria-busy', 'true');
    try {
      const [contents, original, index] = await Promise.all([
        readData(`${edition}/${book}`),
        preferences.original ? getOriginal(notebook.passage, edition).catch(() => null) : null,
        getIndex(),
      ]);
      if (request !== chapterRequest) return;
      const chapterNumbers = Object.keys(contents);
      showReading(chapter, contents, book, preferences.wholeBook ? chapterNumbers : [number], notebook.passage, original);
      ink.reader(edition, book);
      readingTime.load(contents, book);
      activeChapter = key;
      const available = editionBooks(index);
      $('previous').disabled = book === available[0].id && (preferences.wholeBook || number === chapterNumbers[0]);
      $('next').disabled = book === available.at(-1).id && (preferences.wholeBook || number === chapterNumbers.at(-1));
      $('next-bottom').hidden = $('next').disabled;
    } catch {
      if (request !== chapterRequest) return;
      readingTime.clear();
      chapter.replaceChildren(message('Não foi possível carregar o capítulo.'), button('Tentar de novo', 'subtle-button', 'action', 'retry-chapter'));
    } finally {
      if (request === chapterRequest) chapter.setAttribute('aria-busy', 'false');
    }
  }
  if (request !== chapterRequest) return;
  updateSelection();
  if (scroll) {
    const target = document.getElementById(notebook.passage) || chapter.querySelector('.verse.selected');
    if (notebook.passage.endsWith('.1') && (!preferences.wholeBook || number === '1')) window.scrollTo(0, 0);
    else target?.scrollIntoView({ block: 'start' });
  }
  readingTime.refresh();
  renderStudy();
}

async function navigate(passage, { fromVerse = false, study = false, word = null } = {}) {
  const id = parsePassage(passage);
  if (!id) return;
  const [book, chapter, verse] = id.split('.');
  let index = await getIndex();
  if (!index[book] && editions[notebook.edition].testament && !fromVerse) {
    const fallback = await getIndex('blivre');
    if (fallback[book]?.[chapter]?.includes(Number(verse))) {
      notebook.edition = 'blivre';
      index = fallback;
      toast('Passagem aberta na Bíblia Livre.');
    }
  }
  if (!index[book]?.[chapter]?.includes(Number(verse))) {
    toast('Este versículo não está disponível nesta edição.');
    return;
  }
  closeDialogs();
  if (!fromVerse) closeStudy();
  setWord(word);
  if (word) state.study = 'strong';
  notebook.passage = id;
  studyGraphView.followReader();
  persist();
  setView('leitura');
  await renderChapter({ scroll: !fromVerse });
  if (study) openStudy();
}

async function moveChapter(direction) {
  const index = await getIndex();
  const [book, chapter] = notebook.passage.split('.');
  const chapters = Object.keys(index[book]);
  const adjacent = chapters[chapters.indexOf(chapter) + direction];
  if (adjacent && !preferences.wholeBook) return navigate(`${book}.${adjacent}.${index[book][adjacent][0]}`);
  const available = editionBooks(index);
  const neighbor = available[available.findIndex((item) => item.id === book) + direction];
  if (!neighbor) return;
  const otherChapters = Object.keys(index[neighbor.id]);
  const next = direction > 0 || preferences.wholeBook ? otherChapters[0] : otherChapters.at(-1);
  return navigate(`${neighbor.id}.${next}.${index[neighbor.id][next][0]}`);
}

async function getVerse(passage, edition = notebook.edition) {
  const [book, chapter, verse] = passage.split('.');
  if (editions[edition].testament && editions[edition].testament !== bookById[book]?.testament) return { text: '', ranges: [] };
  const rows = (await readData(`${edition}/${book}`))[chapter] || [];
  const parts = rows.filter(([style, number, , , last]) => !['heading', 'break'].includes(style) && (number === verse || last && Number(verse) > Number(number) && Number(verse) <= Number(last)));
  return { text: parts.map((row) => row[2]).join(' '), ranges: parts.find((row) => row[5])?.[5] || [] };
}

async function getVerseText(passage, edition = notebook.edition) {
  return (await getVerse(passage, edition)).text;
}

async function getRefs(passage) {
  const refs = (await readData(`refs/${passage.split('.')[0]}`))[passage] || [];
  const entries = new Map();
  for (const [id, score, end] of refs) if (id !== passage && !entries.has(id)) entries.set(id, { id, score, end });
  return [...entries.values()];
}

function refTitle({ id, end }) {
  if (!end) return labelPassage(id);
  const [book, chapter, verse] = end.split('.');
  const [firstBook, firstChapter] = id.split('.');
  if (book === firstBook && chapter === firstChapter) return `${labelPassage(id)}–${verse}`;
  if (book === firstBook) return `${labelPassage(id)}–${chapter}:${verse}`;
  return `${labelPassage(id)} – ${labelPassage(end)}`;
}

function resultItem(title, info, key, value) {
  const result = button('', 'result', key, value);
  result.append(element('strong', '', title));
  if (info) result.append(element('p', '', info));
  return result;
}

async function renderStudy(limit = 8) {
  const request = ++studyRequest;
  const output = $('study-content');
  const passage = notebook.passage;
  const edition = notebook.edition;
  $('active-text').textContent = '';
  output.replaceChildren(message('Carregando…'));
  for (const tab of document.querySelectorAll('[data-study]')) tab.setAttribute('aria-pressed', String(tab.dataset.study === state.study));
  try {
    const { text, ranges } = await getVerse(passage, edition);
    if (request !== studyRequest) return;
    appendJesusWords($('active-text'), text, 0, ranges);
    if (state.study === 'strong') {
      const original = await getOriginal(passage, edition);
      if (request !== studyRequest) return;
      const words = original[passage] || [];
      if (!words.length) return output.replaceChildren(message('Palavras originais indisponíveis para este versículo.'));
      const caption = element('div', 'language-label');
      const mode = originalEdition(passage, edition);
      const language = mode === 'MT' ? (words.some((word) => word[4] === 2) ? 'Aramaico bíblico' : 'Hebraico bíblico') : 'Grego bíblico';
      caption.append(element('span', 'micro', language), element('span', 'micro', mode === 'MT' ? 'Texto Massorético' : mode === 'TR' ? 'Textus Receptus' : 'Nestle-Aland 28'));
      const selected = state.word?.passage === passage ? state.word : null;
      const match = selected && localReader ? await wordCorrespondence(passage, text, selected.index, words).catch(() => null) : null;
      if (request !== studyRequest) return;
      state.match = match;
      const originalGrid = wordsGrid(words, false, passage);
      const body = [caption, originalGrid, button('Explorar no grafo', 'panel-link', 'action', 'passage-graph')];
      if (selected) {
        const selection = element('p', 'word-match-info');
        const sourceLabel = edition === 'ara' ? ' · Correspondência no original' : ' · Correspondência no original via ARA';
        selection.append(element('strong', '', selected.text), match?.indices.length ? sourceLabel : match?.codes.length ? ' · Strong da fonte ARA' : ' · Sem correspondência segura na base');
        if (match?.codes.length && !match.indices.length) {
          for (const code of match.codes) selection.append(' ', button(code, 'linked-item', 'strong', code));
        }
        body.splice(1, 0, selection);
      }
      output.replaceChildren(...body);
      markCorrespondences();
    } else if (state.study === 'refs') {
      const refs = await getRefs(passage);
      const list = element('div', 'result-list ref-list');
      const items = await Promise.all(refs.slice(0, limit).map(async (ref) => resultItem(refTitle(ref), await getVerseText(ref.id, edition), 'passage', ref.id)));
      if (request !== studyRequest) return;
      list.append(...items);
      output.replaceChildren(element('p', 'micro language-label', `${refs.length} referências cruzadas`), list);
      if (refs.length > limit) output.append(button('Mostrar mais referências', 'subtle-button', 'moreRefs', String(limit + 15)));
      output.append(button('Explorar no grafo', 'panel-link', 'action', 'passage-graph'));
    } else {
      const linked = backlinks(passage, notebook.notes);
      output.replaceChildren(button('Nova nota para este versículo', 'subtle-button', 'action', 'verse-note'));
      for (const note of linked) output.append(resultItem(note.title, note.body.slice(0, 100), 'note', note.id));
      if (!linked.length) output.append(message('Nenhuma nota vinculada a este versículo.'));
    }
  } catch {
    if (request === studyRequest) output.replaceChildren(message('Não foi possível carregar os dados de estudo.'), button('Tentar de novo', 'subtle-button', 'action', 'retry-study'));
  }
}

async function openLexicon(code, page = 20) {
  const request = ++lexiconRequest;
  const content = $('lexicon-content');
  if ($('finder').open) $('finder').close();
  openDialog($('lexicon'));
  if (page === 20) content.replaceChildren(message('Carregando o verbete…'));
  const { entry, description, occurrences, alternatives } = await getLexicon(code, notebook.edition);
  if (request !== lexiconRequest || !$('lexicon').open) return;
  const card = document.createDocumentFragment();
  if (entry) {
    const [id, lemma, transliteration, grammar, gloss, definition, related] = entry;
    const title = element('h3', 'lexicon-lemma');
    title.append(element('bdi', '', lemma));
    const meta = element('div', 'lexicon-meta');
    meta.append(element('span', 'code-badge', `Strong ${baseStrong(code)}`), element('span', 'micro', [transliteration, grammar].filter(Boolean).join(' · ')));
    if (id !== baseStrong(code)) meta.append(element('span', 'micro', `Entrada STEP ${id}`));
    card.append(title, meta);
    if (description) card.append(element('h3', 'lexicon-heading', 'Definição em português'), element('p', 'lexicon-text', description));
    card.append(element('h3', 'lexicon-heading', 'Léxico STEPBible · inglês'), element('p', 'lexicon-text', gloss || ''));
    if (definition) {
      const details = element('details');
      details.append(element('summary', '', 'Ler definição completa'), element('p', 'lexicon-text', definition));
      card.append(details);
    }
    const links = [...new Set([...related, ...alternatives.map(([key]) => key)])];
    if (links.length) {
      const row = element('div', 'graph-links');
      row.append(...links.map((link) => button(link, '', 'strong', link)));
      card.append(element('h3', 'lexicon-heading', 'Entradas relacionadas'), row);
    }
  } else {
    card.append(element('h3', 'lexicon-lemma', code), message('Este código não tem uma definição na base consultada.'));
  }
  const list = element('div', 'graph-links');
  list.append(...occurrences.slice(0, page).map((passage) => button(labelPassage(passage, true), '', 'passage', passage)));
  card.append(element('h3', 'lexicon-heading', `Ocorrências · ${occurrences.length}`), list);
  if (occurrences.length > page) {
    const more = button('Mostrar mais ocorrências', 'panel-link', 'strongMore', code);
    more.dataset.limit = page + 30;
    card.append(more);
  }
  content.replaceChildren(card);
}

function startSearch() {
  searchRequest++;
  clearTimeout(searchTimer);
  $('query').value = '';
  $('search-results').replaceChildren(message('Busque uma passagem, palavra do texto ou um código Strong.'), resultItem('João 1:1', 'Ir para o início de João', 'passage', 'John.1.1'), resultItem('Salmos 23:1', '', 'passage', 'Ps.23.1'), resultItem('G235 · ἀλλά', '', 'strong', 'G235'));
  openDialog($('finder'));
  $('query').focus();
}

async function search(query, request) {
  const output = $('search-results');
  if (!query.trim()) return output.replaceChildren(message('Digite uma passagem, palavra ou código Strong.'));
  const code = strongCode(query);
  if (code) return output.replaceChildren(resultItem(`Consultar Strong ${code}`, '', 'strong', code));
  try {
    const [index, passage] = [await getIndex(), parsePassage(query)];
    if (request !== searchRequest) return;
    const list = document.createDocumentFragment();
    if (passage) {
      const [book, chapter, verse] = passage.split('.');
      if (index[book]?.[chapter]?.includes(Number(verse))) {
        list.append(resultItem(labelPassage(passage), await getVerseText(passage), 'passage', passage));
      } else if (!index[book] && editions[notebook.edition].testament && (await getIndex('blivre'))[book]?.[chapter]?.includes(Number(verse))) {
        list.append(resultItem(labelPassage(passage), 'Abrir na Bíblia Livre', 'passage', passage));
      }
    } else {
      const term = normalize(query);
      for (const book of editionBooks(index).filter((book) => normalize(book.name).startsWith(term)).slice(0, 7)) {
        list.append(resultItem(book.name, 'Abrir capítulos', 'chooseBook', book.id));
      }
      const matchingNotes = notebook.notes.filter((note) => normalize(`${note.title} ${note.body}`).includes(term)).slice(0, 5);
      for (const note of matchingNotes) list.append(resultItem(note.title, 'Nota do caderno', 'note', note.id));
      if (term.length >= 2) {
        const rows = await readData(`search/${notebook.edition}`);
        let found = 0;
        for (const [id, text] of rows) {
          if (!normalize(text).includes(term)) continue;
          list.append(resultItem(labelPassage(id), text, 'passage', id));
          if (++found === 35) break;
        }
      }
    }
    if (request !== searchRequest || !$('finder').open) return;
    output.replaceChildren(list.childNodes.length ? list : message('Nenhum resultado nesta edição.'));
  } catch {
    if (request === searchRequest) output.replaceChildren(message('A busca não pôde ser concluída.'));
  }
}

async function pickBook(book = '') {
  closeDialogs();
  openDialog($('book-picker'));
  const contents = $('book-content');
  contents.replaceChildren(message('Carregando livros…'));
  const index = await getIndex();
  if (!$('book-picker').open) return;
  const available = editionBooks(index);
  if (!book) {
    contents.replaceChildren();
    for (const [id, name] of [['AT', 'Antigo Testamento'], ['NT', 'Novo Testamento']]) {
      const group = available.filter((item) => item.testament === id);
      if (!group.length) continue;
      const grid = element('div', 'book-grid');
      grid.append(...group.map((item) => {
        if (!preferences.wholeBook) return button(item.name, '', 'chooseBook', item.id);
        const [chapter, verses] = Object.entries(index[item.id])[0];
        return button(item.name, '', 'passage', `${item.id}.${chapter}.${verses[0]}`);
      }));
      contents.append(element('h3', '', name), grid);
    }
    return;
  }
  if (!index[book]) return contents.replaceChildren(message('Este livro não está disponível nesta edição.'));
  const chapters = element('div', 'chapter-grid');
  chapters.append(...Object.entries(index[book]).map(([n, verses]) => button(n, '', 'passage', `${book}.${n}.${verses[0]}`)));
  contents.replaceChildren(button('Todos os livros', 'subtle-button', 'action', 'all-books'), element('h3', '', bookById[book].name), chapters);
}

function pickEdition() {
  const contents = $('edition-content');
  contents.replaceChildren();
  for (const local of [true, false]) {
    if (local && !localReader) continue;
    const group = element('div', 'edition-group');
    group.append(element('h3', '', local ? 'Almeida · biblioteca local' : 'Traduções abertas'));
    for (const [id, edition] of Object.entries(editions).filter(([, value]) => Boolean(value.local) === local)) {
      const item = button('', 'edition-option', 'edition', id);
      item.setAttribute('aria-pressed', String(id === notebook.edition));
      const description = element('span', '', edition.name);
      if (edition.testament === 'NT') description.append(element('small', '', 'Novo Testamento'));
      else if (edition.local) description.append(element('small', '', edition.year ? `Sociedade Bíblica do Brasil · ${edition.year}` : 'Sociedade Bíblica do Brasil'));
      item.append(element('b', '', edition.short), description);
      group.append(item);
    }
    contents.append(group);
  }
  openDialog($('edition-picker'));
}

async function chooseEdition(edition) {
  if (!Object.hasOwn(editions, edition) || editions[edition].local && !localReader) return;
  const request = ++editionRequest;
  try {
    const index = await getIndex(edition);
    if (request !== editionRequest) return;
    const [book, chapter, verse] = notebook.passage.split('.');
    let target = notebook.passage;
    if (!index[book]?.[chapter]) {
      const availableBook = editionBooks(index)[0];
      const [firstChapter, verses] = Object.entries(index[availableBook.id])[0];
      target = `${availableBook.id}.${firstChapter}.${verses[0]}`;
      toast(`${editions[edition].short} aberta em ${labelPassage(target)}.`);
    } else if (!index[book][chapter].includes(Number(verse))) {
      const closest = index[book][chapter].reduce((best, next) => Math.abs(next - Number(verse)) < Math.abs(best - Number(verse)) ? next : best);
      target = `${book}.${chapter}.${closest}`;
      toast(`Versículo indisponível nesta edição. Exibindo ${labelPassage(target)}.`);
    }
    const moved = target !== notebook.passage;
    setWord(null);
    notebook.edition = edition;
    notebook.passage = target;
    persist();
    $('edition-picker').close();
    if (state.view === 'estudo') lessons.open();
    await renderChapter({ scroll: moved && state.view === 'leitura' });
  } catch {
    if (request === editionRequest) toast('Os arquivos desta tradução não estão disponíveis no servidor local.');
  }
}

function renderNotebook() {
  const list = $('notes-list');
  const saved = $('saved-list');
  list.replaceChildren();
  saved.replaceChildren(element('h2', '', 'Versículos salvos'));
  if (!notebook.notes.length) list.append(message('Crie uma nota e conecte passagens ou outras notas com [[links]].'));
  if (!notebook.bookmarks.length) saved.append(message('Os versículos que você salvar aparecerão aqui.'));
  for (const note of notebook.notes) list.append(resultItem(note.title, note.body.slice(0, 180) || (note.passage ? labelPassage(note.passage) : ''), 'note', note.id));
  for (const passage of notebook.bookmarks) saved.append(resultItem(labelPassage(passage), '', 'passage', passage));
}

function updateNoteLinks() {
  const preview = $('note-links');
  preview.replaceChildren();
  const id = state.editing?.id;
  const resolved = new Set();
  for (const text of wikiLinks($('note-body').value)) {
    const link = resolveLink(text, notebook.notes);
    if (!link || link.id === id || resolved.has(link.id)) continue;
    resolved.add(link.id);
    preview.append(button(text, 'linked-item', link.type === 'verse' ? 'passage' : 'note', link.id));
  }
  if (id) {
    const incoming = backlinks(id, notebook.notes);
    if (incoming.length) {
      preview.append(element('p', 'micro', 'Notas que citam esta nota'));
      for (const note of incoming) preview.append(button(note.title, 'linked-item', 'note', note.id));
    }
  }
  preview.classList.toggle('note-links', preview.childElementCount > 0);
}

function editNote(id = null, passage = null) {
  const note = notebook.notes.find((entry) => entry.id === id);
  if ($('finder').open) $('finder').close();
  state.editing = note || { passage };
  $('note-title').textContent = note ? 'Editar nota' : 'Nova nota';
  $('note-name').value = note?.title || '';
  $('note-body').value = note?.body || '';
  $('delete-note').hidden = !note;
  $('note-error').hidden = true;
  $('note-passage').replaceChildren();
  if (state.editing.passage) $('note-passage').append(element('span', 'code-badge', labelPassage(state.editing.passage)));
  updateNoteLinks();
  openDialog($('note-editor'));
  $('note-name').focus();
}

function finishNote() {
  persist();
  $('note-editor').close();
  if (state.view === 'notas') renderNotebook();
  if (state.view === 'leitura') renderStudy();
  if (state.view === 'grafo') renderGraph();
}

function verseNode(id, weight = 1, root = false) {
  return { id, weight, root, label: labelPassage(id, !root), type: bookById[id.split('.')[0]].testament };
}

function noteNode(note) { return { id: note.id, type: 'note', label: note.title, weight: 3 }; }

function selectGraphNode(node) {
  if (state.graph === 'lessons') studyGraphView.selectNode(node);
  else if (node.type === 'note') editNote(node.id);
  else navigate(node.id);
}

const graph = createGraph($('graph-canvas'), selectGraphNode);
const studyGraphView = createStudyGraphView({ graph, repaint: renderGraph });

function openStudyGraph() {
  state.graph = 'lessons';
  graph.reset();
  setView('grafo');
  window.scrollTo(0, 0);
}

async function renderGraph() {
  const request = ++graphRequest;
  const passage = notebook.passage;
  const focus = $('graph-focus');
  const list = $('graph-list');
  const nodes = new Map();
  const edges = [];
  const inStudyGraph = state.graph === 'lessons';
  const isCurrent = () => request === graphRequest && state.view === 'grafo';
  list.replaceChildren(message('Carregando conexões…'));
  for (const mode of document.querySelectorAll('[data-graph-mode]')) mode.setAttribute('aria-pressed', String(mode.dataset.graphMode === state.graph));
  focus.hidden = state.graph !== 'passage';
  focus.textContent = labelPassage(passage);
  studyGraphView.show(inStudyGraph);
  $('graph-lesson-key').hidden = !inStudyGraph;
  $('graph-handout-key').hidden = !inStudyGraph;
  $('graph-note-key').hidden = inStudyGraph;
  try {
    if (inStudyGraph) {
      await studyGraphView.render(passage, isCurrent);
      return;
    }
    if (state.graph === 'passage') {
      nodes.set(passage, verseNode(passage, 5, true));
      const refs = await getRefs(passage);
      if (request !== graphRequest) return;
      for (const [index, ref] of refs.slice(0, 45).entries()) {
        nodes.set(ref.id, verseNode(ref.id, index < 9 ? 3 : 1));
        edges.push([passage, ref.id]);
      }
      const neighbors = await Promise.all(refs.slice(0, 9).map(async ({ id }) => [id, await getRefs(id)]));
      const seen = new Set();
      for (const [id, links] of neighbors) {
        const existing = links.filter((link) => link.id !== passage && nodes.has(link.id)).slice(0, 5);
        for (const link of existing) {
          const pair = [id, link.id].sort().join('|');
          if (seen.has(pair)) continue;
          seen.add(pair);
          edges.push([id, link.id]);
        }
      }
      for (const note of backlinks(passage, notebook.notes)) {
        nodes.set(note.id, noteNode(note));
        for (const link of noteLinks(note, notebook.notes)) {
          if (nodes.has(link.id)) edges.push([note.id, link.id]);
        }
      }
    } else {
      for (const note of notebook.notes) nodes.set(note.id, noteNode(note));
      for (const note of notebook.notes) {
        for (const link of noteLinks(note, notebook.notes)) {
          if (link.type === 'verse') nodes.set(link.id, verseNode(link.id, 2));
          edges.push([note.id, link.id]);
        }
      }
      for (const saved of notebook.bookmarks) if (!nodes.has(saved)) nodes.set(saved, verseNode(saved, 2));
    }
    if (request !== graphRequest) return;
    graph.set([...nodes.values()], edges);
    const accessible = element('div', 'graph-links');
    for (const node of nodes.values()) accessible.append(button(node.label, '', node.type === 'note' ? 'note' : 'passage', node.id));
    if (nodes.size) list.replaceChildren(element('h2', '', state.graph === 'passage' ? 'Passagens e notas' : 'Itens do caderno'), accessible);
    else list.replaceChildren(message('Crie notas, salve versículos ou use [[links]] para povoar seu grafo.'), button('Abrir caderno', 'subtle-button', 'view', 'notas'));
  } catch {
    if (isCurrent()) {
      $('study-graph-status').textContent = '';
      list.replaceChildren(message('Não foi possível carregar as conexões.'), button('Tentar de novo', 'subtle-button', 'graphMode', state.graph));
    }
  }
}

const actions = {
  'all-books': () => pickBook(),
  'retry-chapter': () => renderChapter({ replace: true }),
  'retry-study': () => renderStudy(),
  'verse-note': () => editNote(null, notebook.passage),
  'passage-graph': () => { state.graph = 'passage'; setView('grafo'); },
  'study-graph': () => { studyGraphView.followReader(); openStudyGraph(); },
};

document.addEventListener('click', (event) => {
  const trigger = event.target.closest('button, [data-view], .verse');
  if (!trigger || trigger.disabled) return;
  const data = trigger.dataset;
  if (data.view) { event.preventDefault(); setView(data.view); }
  else if (data.close !== undefined) trigger.closest('dialog').close();
  else if (data.strong) openLexicon(data.strong);
  else if (data.strongMore) openLexicon(data.strongMore, Number(data.limit));
  else if (data.study) { state.study = data.study; renderStudy(); }
  else if (data.moreRefs) renderStudy(Number(data.moreRefs));
  else if (data.graphMode) { state.graph = data.graphMode; graph.reset(); renderGraph(); }
  else if (data.studyGraphReference) { studyGraphView.chooseReference(data.studyGraphReference); openStudyGraph(); }
  else if (data.studyGraphLesson) { studyGraphView.chooseLesson(data.studyGraphLesson); openStudyGraph(); }
  else if (data.openLesson) setView('estudo', { lesson: data.openLesson });
  else if (data.passage) navigate(data.passage);
  else if (data.verse && $('chapter').contains(trigger) && !window.getSelection()?.toString()) {
    const point = event.detail > 0 ? document.caretPositionFromPoint?.(event.clientX, event.clientY) : null;
    const range = !point && event.detail > 0 ? document.caretRangeFromPoint?.(event.clientX, event.clientY) : null;
    const node = point?.offsetNode || range?.startContainer;
    const word = node && trigger.contains(node) ? wordFromRange(node, point?.offset ?? range.startOffset) : null;
    navigate(data.verse, { fromVerse: true, study: true, word });
  }
  else if (data.note) editNote(data.note);
  else if (data.chooseBook) pickBook(data.chooseBook);
  else if (data.edition) chooseEdition(data.edition);
  else if (data.action) actions[data.action]?.();
});

document.addEventListener('selectionchange', () => {
  clearTimeout(selectionTimer);
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed || state.view !== 'leitura') return;
  selectionTimer = setTimeout(() => {
    const current = window.getSelection();
    if (!current?.rangeCount || current.isCollapsed) return;
    const range = current.getRangeAt(0);
    if (!$('chapter').contains(range.startContainer)) return;
    const word = wordFromRange(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
    if (!word || word.passage === state.word?.passage && word.index === state.word.index) return;
    navigate(word.passage, { fromVerse: true, study: true, word });
  }, 220);
});
$('chapter').addEventListener('original-ready', markCorrespondences);

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); startSearch(); }
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) closeStudy(true);
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.verse[role="button"]')) {
    event.preventDefault();
    navigate(event.target.dataset.verse, { fromVerse: true, study: true });
  }
});

$('query').addEventListener('input', (event) => {
  const request = ++searchRequest;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => search(event.target.value, request), 100);
});
$('search-open').addEventListener('click', startSearch);
$('book-open').addEventListener('click', () => pickBook());
$('settings-open').addEventListener('click', () => openDialog($('settings')));
$('ink-open').addEventListener('click', async () => {
  const edition = notebook.edition;
  const passage = readingTime.currentPassage() || notebook.passage;
  const [book, chapter] = passage.split('.');
  try {
    const rows = (await readData(`${edition}/${book}`))[chapter];
    if (!rows) throw new Error('Capítulo indisponível');
    ink.open({ passage, edition, rows, preferences });
  } catch { toast('O capítulo não pôde ser aberto para anotações.'); }
});
for (const control of document.querySelectorAll('input[name="reader-theme"]')) {
  control.addEventListener('change', () => {
    preferences.theme = control.value;
    applyAppearance();
    rememberPreferences();
  });
}
$('jesus-color').addEventListener('input', (event) => {
  preferences.jesusColor = event.target.value;
  applyAppearance();
  rememberPreferences();
});
$('reset-jesus-color').addEventListener('click', () => {
  preferences.jesusColor = null;
  applyAppearance();
  rememberPreferences();
  $('jesus-color').focus();
});
$('sources-open').addEventListener('click', () => openDialog($('sources')));
$('study-open').addEventListener('click', openStudy);
$('study-close').addEventListener('click', () => closeStudy(true));
$('previous').addEventListener('click', () => moveChapter(-1));
$('next').addEventListener('click', () => moveChapter(1));
$('next-bottom').addEventListener('click', () => moveChapter(1));
$('bookmark').addEventListener('click', () => {
  const id = notebook.passage;
  const saved = notebook.bookmarks.includes(id);
  notebook.bookmarks = saved ? notebook.bookmarks.filter((entry) => entry !== id) : [id, ...notebook.bookmarks];
  persist();
  updateReaderHeader();
  toast(saved ? 'Marcador removido.' : 'Versículo salvo.');
});
$('edition').addEventListener('click', pickEdition);
$('lesson-edition').addEventListener('click', pickEdition);
document.addEventListener('close', readingTime.refresh, true);
for (const [id, key] of [['show-numbers', 'numbers'], ['show-headings', 'headings'], ['show-original', 'original'], ['whole-book', 'wholeBook'], ['font-size', 'size']]) {
  $(id).addEventListener('input', (event) => {
    if (key === 'wholeBook' || key === 'original' && preferences.wholeBook) {
      notebook.passage = readingTime.currentPassage() || notebook.passage;
      persist();
    }
    preferences[key] = key === 'size' ? Number(event.target.value) : event.target.checked;
    applyPreferences();
    rememberPreferences();
    if (key === 'original' || key === 'wholeBook') renderChapter({ scroll: key === 'wholeBook' || preferences.wholeBook });
    else readingTime.refresh();
  });
}
$('graph-focus').addEventListener('click', () => navigate(notebook.passage));
$('zoom-in').addEventListener('click', () => graph.changeZoom(1.2));
$('zoom-out').addEventListener('click', () => graph.changeZoom(1 / 1.2));
$('reset-graph').addEventListener('click', () => graph.reset());
$('new-note').addEventListener('click', () => editNote());
$('note-body').addEventListener('input', updateNoteLinks);
$('note-form').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const result = saveNote(notebook.notes, { ...state.editing, title: $('note-name').value, body: $('note-body').value });
    notebook.notes = result.notes;
    finishNote();
    toast('Nota salva.');
  } catch (error) {
    $('note-error').textContent = error.message;
    $('note-error').hidden = false;
  }
});
$('delete-note').addEventListener('click', () => {
  if (!state.editing?.id || !window.confirm('Excluir esta nota?')) return;
  notebook.notes = notebook.notes.filter((note) => note.id !== state.editing.id);
  finishNote();
  toast('Nota excluída.');
});

renderIcons();
applyPreferences();
applyAppearance();
if (['#estudo', '#grafo'].includes(location.hash)) setView(location.hash.slice(1));
renderChapter({ scroll: state.view === 'leitura' && preferences.wholeBook });
