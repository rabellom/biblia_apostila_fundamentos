import { editions, labelPassage, readData } from './scripture.js';
import { element, passageReading } from './reader.js';

const preferenceKey = 'verbo-study-lesson';

function labelRange([book, startChapter, startVerse, endChapter, endVerse]) {
  if (startVerse === 1 && endVerse === null) {
    return labelPassage(`${book}.${startChapter}`) + (endChapter === startChapter ? '' : `–${endChapter}`);
  }
  const start = labelPassage(`${book}.${startChapter}.${startVerse}`);
  if (startChapter !== endChapter) return `${start}–${endChapter}:${endVerse}`;
  return endVerse === startVerse ? start : `${start}–${endVerse}`;
}

export function createLessons({ getEdition }) {
  const collection = document.getElementById('lesson-collection');
  const choice = document.getElementById('lesson-choice');
  const editionButton = document.getElementById('lesson-edition');
  const content = document.getElementById('lesson-content');
  const status = document.getElementById('lesson-status');
  let catalog;
  let currentKey;
  let request = 0;
  let savedLesson;
  try { savedLesson = localStorage.getItem(preferenceKey); } catch {}

  function listLessons(selected) {
    const options = catalog.lessons.filter((lesson) => lesson.collection === collection.value);
    choice.replaceChildren(...options.map((lesson) => new Option(lesson.label || lesson.title, lesson.id)));
    if (options.some((lesson) => lesson.id === selected)) choice.value = selected;
  }

  async function render() {
    const lesson = catalog.lessons.find(({ id }) => id === choice.value);
    if (!lesson) return;
    const edition = getEdition();
    const key = `${edition}:${lesson.id}`;
    editionButton.textContent = editions[edition].short;
    if (key === currentKey) return;
    const version = ++request;
    currentKey = key;
    try { localStorage.setItem(preferenceKey, lesson.id); } catch {}
    content.replaceChildren();
    content.setAttribute('aria-busy', 'true');
    status.textContent = 'Carregando as passagens…';
    let failed = false;
    const groups = await Promise.all(lesson.groups.map(async (group) => {
      const passages = await Promise.all(group.passages.map(async (range) => {
        const [book, chapter, verse] = range;
        const title = labelRange(range);
        const section = element('section', 'lesson-passage');
        const heading = element('h4', '', title);
        const link = element('button', 'lesson-reader-link', 'Abrir no leitor');
        link.type = 'button';
        link.dataset.passage = `${book}.${chapter}.${verse}`;
        link.setAttribute('aria-label', `Abrir ${title} no leitor`);
        const header = element('header', 'lesson-passage-head');
        header.append(heading, link);
        section.append(header);
        const scripture = element('div', 'bible-text');
        let sourceEdition = edition;
        try {
          const index = await readData(`index/${edition}`);
          if (!index[book]?.[chapter]) sourceEdition = 'blivre';
          let fragment = passageReading(await readData(`${sourceEdition}/${book}`), range);
          if (!fragment.childNodes.length && sourceEdition !== 'blivre') {
            sourceEdition = 'blivre';
            fragment = passageReading(await readData(`blivre/${book}`), range);
          }
          if (!fragment.childNodes.length) throw new Error('Passagem indisponível');
          if (sourceEdition !== edition) heading.append(element('small', 'lesson-fallback', editions[sourceEdition].short));
          scripture.append(fragment);
        } catch {
          failed = true;
          scripture.append(element('p', 'load-message', 'Não foi possível carregar esta passagem.'));
        }
        section.append(scripture);
        return section;
      }));
      const section = element('section', 'lesson-group');
      if (group.title) {
        const header = element('header', 'lesson-topic');
        header.append(element('h3', '', group.title));
        if (group.pages) {
          const [first, last] = group.pages;
          header.append(element('small', '', first === last ? `PDF · p. ${first}` : `PDF · p. ${first}–${last}`));
        }
        section.append(header);
      }
      section.append(...passages);
      return section;
    }));
    if (version !== request) return;
    const count = lesson.groups.reduce((sum, group) => sum + group.passages.length, 0);
    status.textContent = count ? `${count} ${count === 1 ? 'passagem' : 'passagens'}` : 'Sem passagens identificadas neste material.';
    const header = element('header', 'lesson-intro');
    header.append(element('h2', '', lesson.title));
    if (lesson.source) header.append(element('p', 'micro lesson-source', lesson.source));
    if (lesson.summary) header.append(element('p', 'lesson-summary', lesson.summary));
    content.replaceChildren(header, ...groups);
    if (failed) {
      const retry = element('button', 'subtle-button', 'Recarregar passagens');
      retry.type = 'button';
      retry.addEventListener('click', () => { currentKey = undefined; render(); });
      content.prepend(retry);
    }
    content.removeAttribute('aria-busy');
  }

  collection.addEventListener('change', () => { listLessons(); render(); });
  choice.addEventListener('change', render);

  return {
    async open() {
      if (!catalog) {
        status.textContent = 'Carregando lições…';
        try {
          const data = await readData('studies/catalog');
          if (!catalog) {
            catalog = data;
            const remembered = catalog.lessons.find(({ id }) => id === savedLesson);
            collection.replaceChildren(...catalog.collections.map(({ title, id }) => new Option(title, id)));
            if (remembered) collection.value = remembered.collection;
            listLessons(remembered?.id);
          }
        } catch {
          status.textContent = 'Não foi possível carregar o catálogo. Abra Estudo novamente para tentar de novo.';
          return;
        }
      }
      await render();
    },
  };
}
