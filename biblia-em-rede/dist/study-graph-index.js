import { books, bookById, labelPassage, labelRange, parsePassage, readData } from './scripture.js';

const turn = Math.PI * (3 - Math.sqrt(5));
const bookOrder = new Map(books.map(({ id }, i) => [id, i]));
const distinct = (ranges) => [...new Map(ranges.map((range) => [range.join('.'), range])).values()];
const firstId = ([book, chapter, verse]) => `${book}.${chapter}.${verse}`;

function surface(i, count, radius) {
  const z = (2 * (i + .5) / count - 1) * radius;
  const horizontal = Math.sqrt(Math.max(0, radius ** 2 - z ** 2));
  return [Math.cos(i * turn) * horizontal, Math.sin(i * turn) * horizontal, z];
}

function position(node, [x, y, z]) {
  return { ...node, position: [x, y, z] };
}

function verseNode(id, weight = 1) {
  return { id, type: bookById[id.split('.')[0]].testament, label: labelPassage(id, true), weight };
}

export function makeStudyGraph(catalog, bible) {
  const records = new Map();
  const byVerse = new Map();
  const collections = catalog.collections.filter(({ id }) => id !== 'consolidada');
  const collectionNames = new Map(catalog.collections.map(({ id, title }) => [id, title]));
  const allCollections = collections.map(({ id }) => id);

  function verses([book, startChapter, startVerse, endChapter, endVerse]) {
    const ids = [];
    for (let chapter = startChapter; chapter <= endChapter; chapter += 1) {
      const first = chapter === startChapter ? startVerse : 1;
      const last = chapter === endChapter ? endVerse ?? Infinity : Infinity;
      for (const verse of bible[book]?.[chapter] || []) {
        if (verse >= first && verse <= last) ids.push(`${book}.${chapter}.${verse}`);
      }
    }
    return ids;
  }

  for (const lesson of catalog.lessons) {
    const ranges = distinct(lesson.groups.flatMap(({ passages }) => passages));
    const citations = ranges.map((range) => ({ range, verses: new Set(verses(range)) }));
    const ids = new Set(citations.flatMap((citation) => [...citation.verses]));
    const sourceName = collectionNames.get(lesson.collection);
    records.set(lesson.id, { ...lesson, sourceName, ranges, citations, verses: ids });
    if (lesson.collection === 'consolidada') continue;
    for (const id of ids) {
      if (!byVerse.has(id)) byVerse.set(id, new Set());
      byVerse.get(id).add(lesson.id);
    }
  }

  const lessonNode = (lesson) => ({
    id: lesson.id, type: lesson.collection === 'fundamentos' || lesson.collection === 'consolidada' ? 'lesson' : 'handout',
    label: lesson.label || lesson.title, weight: 3,
  });

  const compareVerses = (a, b) => {
    const [ab, ac, av] = a.split('.');
    const [bb, bc, bv] = b.split('.');
    return bookOrder.get(ab) - bookOrder.get(bb) || ac - bc || av - bv;
  };

  const originals = [...records.values()].filter(({ collection }) => collection !== 'consolidada');
  let lastOverview;

  function overview(collectionIds = allCollections) {
    const key = collectionIds.join(',');
    if (lastOverview?.key === key) return lastOverview.result;
    const included = new Set(collectionIds);
    const lessons = originals.filter(({ collection }) => included.has(collection));
    const verseCounts = new Map();
    const nodes = [];
    const edges = [];
    for (const [i, lesson] of lessons.entries()) {
      nodes.push(position(lessonNode(lesson), surface(i, lessons.length, 1.04)));
      for (const id of lesson.verses) {
        verseCounts.set(id, (verseCounts.get(id) || 0) + 1);
        edges.push([lesson.id, id]);
      }
    }
    const byBook = new Map();
    for (const id of verseCounts.keys()) {
      const book = id.split('.')[0];
      if (!byBook.has(book)) byBook.set(book, []);
      byBook.get(book).push(id);
    }
    for (const [book, ids] of byBook) {
      const center = surface(bookOrder.get(book), books.length, .78);
      for (const [i, id] of ids.sort(compareVerses).entries()) {
        const local = surface(i, ids.length, .08 + .007 * Math.sqrt(ids.length));
        nodes.push(position(verseNode(id, Math.min(7, verseCounts.get(id))), center.map((axis, j) => axis + local[j])));
      }
    }
    const result = { nodes, edges, lessons };
    lastOverview = { key, result };
    return result;
  }

  function parseReference(text) {
    const match = text.trim().match(/^(.+?)[.\s]+(\d{1,3})(?:\s*[:.,]\s*(\d{1,3}))?(?:\s*[-–—]\s*(?:(\d{1,3})\s*[:.,]\s*)?(\d{1,3}))?$/u);
    if (!match) return null;
    const [, name, chapter, verse, nextChapter, end] = match;
    const book = parsePassage(`${name} ${chapter}:1`)?.split('.')[0];
    const firstChapter = Number(chapter);
    const firstVerse = Number(verse || 1);
    const lastChapter = Number(nextChapter || (!verse && end) || chapter);
    const lastVerse = verse ? Number(end || verse) : null;
    const start = bible[book]?.[firstChapter];
    const finish = bible[book]?.[lastChapter];
    if (!start?.includes(firstVerse) || !finish || lastChapter < firstChapter || !verse && nextChapter ||
        lastVerse !== null && (!finish.includes(lastVerse) || lastChapter === firstChapter && lastVerse < firstVerse)) return null;
    return [book, firstChapter, firstVerse, lastChapter, lastVerse];
  }

  function focus(selection, collectionIds = allCollections) {
    const range = selection.range;
    const selectedLesson = records.get(selection.lesson);
    if (!range && !selectedLesson) return null;
    const selectedVerses = range ? verses(range) : [...selectedLesson.verses];
    const ids = new Set(selectedVerses.flatMap((id) => [...(byVerse.get(id) || [])]));
    const included = new Set(collectionIds);
    const related = originals.filter((lesson) => ids.has(lesson.id) && lesson !== selectedLesson && included.has(lesson.collection));
    const requested = new Set(selectedVerses);
    const rootId = range ? selectedVerses.length === 1 ? selectedVerses[0] : `range:${range.join('.')}` : selectedLesson.id;
    const root = range
      ? { ...verseNode(selectedVerses[0] || firstId(range)), id: rootId, label: labelRange(range, true) }
      : lessonNode(selectedLesson);
    const nodes = [{ ...root, root: true }];
    const edges = [];
    const neighbors = new Set(selectedLesson ? selectedVerses : []);
    if (selectedLesson) {
      for (const id of selectedVerses) edges.push([selectedLesson.id, id, true]);
    }

    for (const [i, lesson] of related.entries()) {
      const angle = -Math.PI / 2 + 2 * Math.PI * i / related.length;
      const radius = .52 + .12 * (i % 2);
      nodes.push(position({ ...lessonNode(lesson), active: true },
        [radius * Math.cos(angle), radius * Math.sin(angle), .08 * Math.sin(i * turn)]));
      if (range) edges.push([root.id, lesson.id, true]);
      for (const id of lesson.verses) {
        const shared = requested.has(id);
        if (range ? shared : !shared) continue;
        neighbors.add(id);
        edges.push([lesson.id, id]);
      }
    }
    const otherVerses = [...neighbors].sort(compareVerses);
    for (const [i, id] of otherVerses.entries()) {
      const angle = turn * i;
      const radius = .78 + .28 * ((i * .61803398875) % 1);
      nodes.push(position(verseNode(id, Math.min(6, byVerse.get(id)?.size || 1)),
        [Math.cos(angle) * radius, Math.sin(angle) * radius, .41 * Math.sin(angle * 1.4)]));
    }
    return {
      nodes, edges, range, lesson: selectedLesson,
      related: related.map((lesson) => ({
        lesson,
        matches: range ? lesson.citations.filter((citation) =>
          selectedVerses.some((verse) => citation.verses.has(verse))).map(({ range: cited }) => cited) : [],
        sharedCount: range ? 0 : [...lesson.verses].filter((id) => requested.has(id)).length,
      })),
      texts: selectedLesson ? selectedLesson.ranges : distinct(related.flatMap((lesson) => lesson.ranges)),
    };
  }

  return { collections, overview, parseReference, focus };
}

export function visibleStudyGraph(data, { lessons, passages, links }) {
  const nodes = data.nodes.filter((node) =>
    node.root || (node.type === 'AT' || node.type === 'NT' ? passages : lessons));
  const visible = new Set(nodes.map(({ id }) => id));
  let edges = [];
  if (links) {
    if (passages && lessons) edges = data.edges;
    else edges = data.edges.filter(([from, to]) => visible.has(from) && visible.has(to));
    if (!passages && lessons && data.lesson) {
      edges = data.related.map(({ lesson }) => [data.lesson.id, lesson.id, true]);
    }
  }
  return { nodes, edges, dense: nodes.length > 200 };
}

let model;
export function loadStudyGraph() {
  model ??= Promise.all([readData('studies/catalog'), readData('index/blivre')])
    .then(([catalog, index]) => makeStudyGraph(catalog, index))
    .catch((error) => { model = undefined; throw error; });
  return model;
}
