import { editions, labelRange, readData } from './scripture.js';
import { element, passageReading } from './reader.js';

const preferenceKey = 'verbo-study-lesson';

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
        const controls = element('div', 'lesson-passage-actions');
        const graph = element('button', 'lesson-reader-link', 'Ver no grafo');
        graph.type = 'button';
        graph.dataset.studyGraphReference = title;
        graph.setAttribute('aria-label', `Ver ${title} no grafo de lições`);
        controls.append(graph);
        controls.append(link);
        header.append(heading, controls);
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
    const connections = element('button', 'subtle-button lesson-connections', 'Ver conexões da lição');
    connections.type = 'button';
    connections.dataset.studyGraphLesson = lesson.id;
    header.append(connections);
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
    async open(lessonId) {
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
      const target = lessonId && catalog.lessons.find(({ id }) => id === lessonId);
      if (target) {
        collection.value = target.collection;
        listLessons(target.id);
      }
      await render();
    },
  };
}
