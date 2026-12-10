import { editions, normalize, parsePassage, wikiLinks } from './scripture.js';

const storageKey = 'biblia-em-rede-notebook-v1';

export function readNotebook() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return {
      notes: Array.isArray(saved.notes) ? saved.notes : [],
      bookmarks: Array.isArray(saved.bookmarks) ? saved.bookmarks : [],
      passage: parsePassage(saved.passage || '') || 'John.1.1',
      edition: Object.hasOwn(editions, saved.edition) ? saved.edition : 'blivre',
    };
  } catch {
    return { notes: [], bookmarks: [], passage: 'John.1.1', edition: 'blivre' };
  }
}

export function writeNotebook(notebook) {
  localStorage.setItem(storageKey, JSON.stringify(notebook));
}

export function resolveLink(text, notes) {
  const passage = parsePassage(text);
  if (passage) return { type: 'verse', id: passage };
  const note = notes.find((candidate) => normalize(candidate.title) === normalize(text));
  return note ? { type: 'note', id: note.id } : null;
}

export function noteLinks(note, notes) {
  const unique = new Map();
  if (note.passage) unique.set(note.passage, { type: 'verse', id: note.passage });
  for (const text of wikiLinks(note.body)) {
    const link = resolveLink(text, notes);
    if (link && link.id !== note.id) unique.set(link.id, link);
  }
  return [...unique.values()];
}

export function backlinks(id, notes) {
  return notes.filter((note) => noteLinks(note, notes).some((link) => link.id === id));
}

export function saveNote(notes, { id, title, body, passage }) {
  const name = title.trim();
  if (!name) throw new Error('Dê um título à nota.');
  if (parsePassage(name)) throw new Error('Escolha um título diferente de uma referência bíblica.');
  if (notes.some((note) => note.id !== id && normalize(note.title) === normalize(name))) {
    throw new Error('Já existe uma nota com esse título.');
  }

  const existing = notes.find((note) => note.id === id);
  const saved = {
    id: existing?.id || crypto.randomUUID(),
    title: name,
    body,
    passage: passage || null,
    updatedAt: new Date().toISOString(),
  };
  const updated = notes.filter((note) => note.id !== saved.id).map((note) => {
    if (!existing || existing.title === saved.title) return note;
    const updatedBody = note.body.replace(/\[\[([^\[\]\n]+)\]\]/g, (match, link) =>
      normalize(link) === normalize(existing.title) ? `[[${saved.title}]]` : match,
    );
    return updatedBody === note.body ? note : { ...note, body: updatedBody };
  });
  return { note: saved, notes: [saved, ...updated] };
}
