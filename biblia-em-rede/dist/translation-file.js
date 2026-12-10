import { books, resolveBook } from './scripture.js';

export function parseTranslationFile(input) {
  const entries = Array.isArray(input) ? input : input?.books;
  if (!Array.isArray(entries)) throw new Error('O JSON precisa conter uma lista de livros com capítulos e versículos.');

  const contents = {};
  const canonicalOrder = entries.length === books.length && entries.every((entry) => Array.isArray(entry?.chapters));
  for (const [index, entry] of entries.entries()) {
    if (!Array.isArray(entry?.chapters)) throw new Error('Um dos livros está sem capítulos no arquivo.');
    const exact = books.find((book) => book.name.toLowerCase() === entry.name?.toLowerCase())?.id;
    const book = exact || [entry.code, entry.name, entry.abbrev]
      .filter((name) => typeof name === 'string').map(resolveBook).find(Boolean) || (canonicalOrder ? books[index].id : null);
    if (!book || Object.hasOwn(contents, book)) throw new Error('O JSON tem um livro repetido ou com nome desconhecido.');

    const chapters = {};
    for (const [chapterIndex, chapter] of entry.chapters.entries()) {
      const chapterNumber = Array.isArray(chapter) ? chapterIndex + 1 : Number(chapter?.number);
      const verses = Array.isArray(chapter) ? chapter : chapter?.verses;
      if (!Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > 150 || !Array.isArray(verses)) {
        throw new Error('O JSON tem um capítulo em formato inválido.');
      }
      const chapterText = {};
      for (const [verseIndex, verse] of verses.entries()) {
        const number = typeof verse === 'object' && verse !== null ? Number(verse.number) : verseIndex + 1;
        const text = typeof verse === 'object' && verse !== null ? verse.text : verse;
        if (text === '' || text === null) continue;
        if (typeof text !== 'string' || !Number.isInteger(number) || number < 1 || number > 176 || Object.hasOwn(chapterText, number)) {
          throw new Error('O JSON tem um versículo duplicado ou em formato inválido.');
        }
        if (text.trim()) chapterText[number] = text.trim();
      }
      if (Object.keys(chapterText).length) chapters[chapterNumber] = chapterText;
    }
    if (!Object.keys(chapters).length) throw new Error('O JSON tem um livro sem texto para ler.');
    contents[book] = chapters;
  }
  if (Object.keys(contents).length !== books.length) throw new Error('Escolha o arquivo da Bíblia completa, com os 66 livros.');
  return contents;
}
