import { labelRange } from './scripture.js';
import { element } from './reader.js';
import { loadStudyGraph, visibleStudyGraph } from './study-graph-index.js';

const filterKey = 'verbo-study-graph-filters';

function control(label, className, key, value) {
  const button = element('button', className, label);
  button.type = 'button';
  button.dataset[key] = value;
  return button;
}

function lessonLinks(entries) {
  const list = element('ul', 'study-graph-lessons');
  for (const { lesson, matches = [], sharedCount = 0 } of entries) {
    const row = element('li', matches.length || sharedCount ? 'matches' : '');
    if (lesson.collection !== 'fundamentos') row.classList.add('handout');
    const heading = element('div', '');
    heading.append(element('small', 'study-graph-source', lesson.sourceName));
    const title = control(lesson.label, 'study-graph-title', 'studyGraphLesson', lesson.id);
    heading.append(title);
    const open = control('Abrir lição', 'subtle-button', 'openLesson', lesson.id);
    open.setAttribute('aria-label', `Abrir lição ${lesson.label} em ${lesson.sourceName}`);
    row.append(heading, open);
    if (matches.length) row.append(element('small', 'study-graph-matches', matches.map((range) => labelRange(range)).join(' · ')));
    else if (sharedCount) row.append(element('small', 'study-graph-matches',
      `${sharedCount} ${sharedCount === 1 ? 'versículo' : 'versículos'} em comum`));
    list.append(row);
  }
  return list;
}

function textLinks(texts, singleLesson) {
  const fold = element('details', 'study-graph-details');
  fold.append(element('summary', '', `Textos ${singleLesson ? 'da lição' : 'das lições'} (${texts.length})`));
  fold.addEventListener('toggle', () => {
    if (!fold.open || fold.children.length > 1) return;
    const list = element('div', 'graph-links');
    for (const range of texts) {
      const label = labelRange(range);
      list.append(control(label, '', 'studyGraphReference', label));
    }
    fold.append(list);
  });
  return fold;
}

export function createStudyGraphView({ graph, repaint }) {
  const form = document.getElementById('study-graph-controls');
  const query = document.getElementById('study-graph-query');
  const filter = document.getElementById('study-graph-filter');
  const collectionList = document.getElementById('study-graph-collection');
  const status = document.getElementById('study-graph-status');
  const openReader = document.getElementById('study-graph-reader');
  const list = document.getElementById('graph-list');
  // Undefined follows the Bible reader. Null opens the complete map.
  let selection;
  let displayedSelection;
  const collections = new Map();
  const layers = ['lessons', 'passages', 'links'].map((name) => form.elements.namedItem(name));
  let saved;
  try { saved = JSON.parse(localStorage.getItem(filterKey)); } catch {}
  for (const layer of layers) layer.checked = saved?.[layer.name] !== false;

  function populateCollections(options) {
    if (collections.size) return;
    const allowed = Array.isArray(saved?.collections) ? new Set(saved.collections) : null;
    for (const { id, title } of options) {
      const input = element('input', '');
      input.type = 'checkbox';
      input.checked = !allowed || allowed.has(id);
      const label = element('label', '');
      label.append(input, ' ', title);
      collectionList.append(label);
      collections.set(id, input);
    }
  }

  function displayOptions() {
    return Object.fromEntries(layers.map(({ name, checked }) => [name, checked]));
  }

  function selectedCollections() {
    return [...collections].filter(([, input]) => input.checked).map(([id]) => id);
  }

  function changeFilters() {
    if (collections.size) {
      try {
        localStorage.setItem(filterKey, JSON.stringify({ ...displayOptions(), collections: selectedCollections() }));
      } catch {}
    }
    repaint();
  }

  function draw(data) {
    const scene = visibleStudyGraph(data, displayOptions());
    graph.set(scene.nodes, scene.edges, { dense: scene.dense });
    return scene.nodes;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!query.value.trim()) return;
    selection = { reference: query.value.trim() };
    repaint();
  });
  document.getElementById('study-graph-all').addEventListener('click', () => {
    selection = null;
    query.value = '';
    repaint();
  });
  filter.addEventListener('change', changeFilters);
  filter.addEventListener('click', (event) => {
    const preset = event.target.closest('button[data-collection-preset]')?.dataset.collectionPreset;
    if (!preset || !collections.size) return;
    for (const [id, input] of collections) {
      input.checked = preset === 'all' || (preset === 'fundamentos' ? id === 'fundamentos' : id !== 'fundamentos');
    }
    changeFilters();
  });

  return {
    show(active) {
      form.hidden = !active;
      status.hidden = !active;
    },
    followReader() { selection = undefined; },
    chooseReference(reference) { selection = { reference }; },
    chooseLesson(lesson) { selection = { lesson }; },
    selectNode(node) {
      if (['lesson', 'handout'].includes(node.type)) selection = { lesson: node.id };
      else if (!node.root && ['AT', 'NT'].includes(node.type)) selection = { reference: node.id };
      else return;
      repaint();
    },
    async render(readerPassage, isCurrent) {
      const selected = selection === undefined ? { reference: readerPassage } : selection;
      status.textContent = 'Carregando o mapa de lições…';
      openReader.hidden = true;
      const model = await loadStudyGraph();
      if (!isCurrent()) return;
      populateCollections(model.collections);
      const sourceIds = selectedCollections();
      const range = selected?.reference && model.parseReference(selected.reference);
      const key = selected?.reference || selected?.lesson || '';
      if (displayedSelection !== key) {
        query.value = range ? labelRange(range) : selected?.reference || '';
        displayedSelection = key;
      }
      const invalid = Boolean(selected?.reference && !range);
      query.setAttribute('aria-invalid', String(invalid));
      if (!selected || invalid) {
        const data = model.overview(sourceIds);
        const visible = draw(data);
        const lessonCount = visible.filter(({ type }) => type === 'lesson' || type === 'handout').length;
        const verseCount = visible.length - lessonCount;
        const counts = [];
        if (lessonCount) counts.push(`${lessonCount} ${lessonCount === 1 ? 'lição' : 'lições'}`);
        if (verseCount) counts.push(`${verseCount.toLocaleString('pt-BR')} ${verseCount === 1 ? 'versículo' : 'versículos'}`);
        status.textContent = invalid ? 'Referência inválida. Experimente João 3:16, Atos 2:37–38 ou Atos 2.' :
          counts.join(' · ') || 'Selecione uma coleção e pelo menos um tipo de item para exibir o mapa.';
        list.replaceChildren();
        if (!data.lessons.length) return;
        const directory = element('details', 'study-graph-details');
        directory.append(element('summary', '', 'Lições das coleções selecionadas'),
          lessonLinks(data.lessons.map((lesson) => ({ lesson }))));
        list.replaceChildren(directory);
        return;
      }

      const data = model.focus(range ? { range } : selected, sourceIds);
      if (!data) {
        status.textContent = 'Lição indisponível no catálogo.';
        list.replaceChildren();
        return;
      }
      draw(data);
      if (range) {
        const count = data.related.length;
        const label = labelRange(range);
        const [book, chapter, verse] = range;
        openReader.hidden = false;
        openReader.dataset.passage = `${book}.${chapter}.${verse}`;
        status.textContent = count ? `${label} · ${count} ${count === 1 ? 'lição relacionada' : 'lições relacionadas'}` :
          `${label} · Nenhuma citação encontrada nas coleções selecionadas.`;
        list.replaceChildren();
        if (count) list.append(element('h2', '', 'Lições relacionadas'), lessonLinks(data.related));
      } else {
        status.textContent = `${data.lesson.sourceName} · ${data.lesson.label}`;
        list.replaceChildren(control('Abrir lição no estudo', 'subtle-button', 'openLesson', data.lesson.id));
      }
      if (data.texts.length) list.append(textLinks(data.texts, Boolean(data.lesson)));
      if (data.lesson) {
        if (data.related.length) list.append(element('h2', '', 'Lições com textos em comum'),
          lessonLinks(data.related.sort((a, b) => b.sharedCount - a.sharedCount)));
        else list.append(element('p', 'micro', 'Nenhum texto em comum nas coleções selecionadas.'));
      }
    },
  };
}
