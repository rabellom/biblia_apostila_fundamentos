export const books = [
  ['Gen', 'GEN', 'Gênesis', 'Gn'], ['Exod', 'EXO', 'Êxodo', 'Êx'],
  ['Lev', 'LEV', 'Levítico', 'Lv'], ['Num', 'NUM', 'Números', 'Nm'],
  ['Deut', 'DEU', 'Deuteronômio', 'Dt'], ['Josh', 'JOS', 'Josué', 'Js'],
  ['Judg', 'JDG', 'Juízes', 'Jz'], ['Ruth', 'RUT', 'Rute', 'Rt'],
  ['1Sam', '1SA', '1 Samuel', '1Sm'], ['2Sam', '2SA', '2 Samuel', '2Sm'],
  ['1Kgs', '1KI', '1 Reis', '1Rs'], ['2Kgs', '2KI', '2 Reis', '2Rs'],
  ['1Chr', '1CH', '1 Crônicas', '1Cr'], ['2Chr', '2CH', '2 Crônicas', '2Cr'],
  ['Ezra', 'EZR', 'Esdras', 'Ed'], ['Neh', 'NEH', 'Neemias', 'Ne'],
  ['Esth', 'EST', 'Ester', 'Et'], ['Job', 'JOB', 'Jó', 'Jó'],
  ['Ps', 'PSA', 'Salmos', 'Sl'], ['Prov', 'PRO', 'Provérbios', 'Pv'],
  ['Eccl', 'ECC', 'Eclesiastes', 'Ec'], ['Song', 'SNG', 'Cânticos', 'Ct'],
  ['Isa', 'ISA', 'Isaías', 'Is'], ['Jer', 'JER', 'Jeremias', 'Jr'],
  ['Lam', 'LAM', 'Lamentações', 'Lm'], ['Ezek', 'EZK', 'Ezequiel', 'Ez'],
  ['Dan', 'DAN', 'Daniel', 'Dn'], ['Hos', 'HOS', 'Oseias', 'Os'],
  ['Joel', 'JOL', 'Joel', 'Jl'], ['Amos', 'AMO', 'Amós', 'Am'],
  ['Obad', 'OBA', 'Obadias', 'Ob'], ['Jonah', 'JON', 'Jonas', 'Jn'],
  ['Mic', 'MIC', 'Miqueias', 'Mq'], ['Nah', 'NAM', 'Naum', 'Na'],
  ['Hab', 'HAB', 'Habacuque', 'Hc'], ['Zeph', 'ZEP', 'Sofonias', 'Sf'],
  ['Hag', 'HAG', 'Ageu', 'Ag'], ['Zech', 'ZEC', 'Zacarias', 'Zc'],
  ['Mal', 'MAL', 'Malaquias', 'Ml'], ['Matt', 'MAT', 'Mateus', 'Mt'],
  ['Mark', 'MRK', 'Marcos', 'Mc'], ['Luke', 'LUK', 'Lucas', 'Lc'],
  ['John', 'JHN', 'João', 'Jo'], ['Acts', 'ACT', 'Atos', 'At'],
  ['Rom', 'ROM', 'Romanos', 'Rm'], ['1Cor', '1CO', '1 Coríntios', '1Co'],
  ['2Cor', '2CO', '2 Coríntios', '2Co'], ['Gal', 'GAL', 'Gálatas', 'Gl'],
  ['Eph', 'EPH', 'Efésios', 'Ef'], ['Phil', 'PHP', 'Filipenses', 'Fp'],
  ['Col', 'COL', 'Colossenses', 'Cl'], ['1Thess', '1TH', '1 Tessalonicenses', '1Ts'],
  ['2Thess', '2TH', '2 Tessalonicenses', '2Ts'], ['1Tim', '1TI', '1 Timóteo', '1Tm'],
  ['2Tim', '2TI', '2 Timóteo', '2Tm'], ['Titus', 'TIT', 'Tito', 'Tt'],
  ['Phlm', 'PHM', 'Filemom', 'Fm'], ['Heb', 'HEB', 'Hebreus', 'Hb'],
  ['Jas', 'JAS', 'Tiago', 'Tg'], ['1Pet', '1PE', '1 Pedro', '1Pe'],
  ['2Pet', '2PE', '2 Pedro', '2Pe'], ['1John', '1JN', '1 João', '1Jo'],
  ['2John', '2JN', '2 João', '2Jo'], ['3John', '3JN', '3 João', '3Jo'],
  ['Jude', 'JUD', 'Judas', 'Jd'], ['Rev', 'REV', 'Apocalipse', 'Ap'],
].map(([id, usfm, name, short], index) => ({ id, usfm, name, short, testament: index < 39 ? 'AT' : 'NT' }));

export const editions = {
  ara: { short: 'ARA', name: 'Almeida Revista e Atualizada', year: '1993', greek: 'NA28', local: true },
  arc: { short: 'ARC', name: 'Almeida Revista e Corrigida', greek: 'TR', local: true },
  naa: { short: 'NAA', name: 'Nova Almeida Atualizada', year: '2017', greek: 'NA28', local: true },
  blivre: { short: 'BLIVRE', name: 'Bíblia Livre', greek: 'TR' },
  bpm: { short: 'BPM', name: 'Bíblia Portuguesa Mundial', greek: 'NA28' },
  alm1911: { short: 'ALM1911', name: 'Almeida 1911', greek: 'TR' },
  onbv: { short: 'ONBV', name: 'Biblica® Open Nova Bíblia Viva™', greek: 'NA28' },
  blt: { short: 'BLT', name: 'Bíblia Livre Para Todos', greek: 'NA28', testament: 'NT' },
  tft: { short: 'TFT', name: 'Tradução para Tradutores', greek: 'NA28', testament: 'NT' },
};

export function normalize(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

const normalizeBook = (text) => normalize(text).replace(/[.\s]/g, '');
const aliases = new Map(books.flatMap((book) =>
  [book.id, book.usfm, book.name, book.short].map((alias) => [normalizeBook(alias), book.id]),
));
aliases.set('salmo', 'Ps');
aliases.set('cantares', 'Song');
aliases.set('cantaresdesalomao', 'Song');
aliases.set('cronicas1', '1Chr');
aliases.set('cronicas2', '2Chr');
aliases.set('jud', 'Jude');
aliases.set('apocalypse', 'Rev');

export const bookById = Object.fromEntries(books.map((book) => [book.id, book]));

export function resolveBook(text) {
  return aliases.get(normalizeBook(text));
}

export function parsePassage(text) {
  const match = text.trim().match(/^(.+?)[.\s]*(\d{1,3})(?:[:.,](\d{1,3}))?$/u);
  if (!match) return null;
  const book = /^jó$/iu.test(match[1].trim()) ? 'Job' : resolveBook(match[1]);
  const chapter = Number(match[2]);
  const verse = Number(match[3] || 1);
  return book && chapter && verse ? `${book}.${chapter}.${verse}` : null;
}

export function labelPassage(passage, short = false) {
  const [id, chapter, verse] = passage.split('.');
  const name = bookById[id]?.[short ? 'short' : 'name'] || id;
  return `${name} ${chapter}${verse ? `:${verse}` : ''}`;
}

export function labelRange([book, firstChapter, firstVerse, lastChapter, lastVerse], short = false) {
  if (firstVerse === 1 && lastVerse === null) {
    const start = labelPassage(`${book}.${firstChapter}`, short);
    return firstChapter === lastChapter ? start : `${start}–${lastChapter}`;
  }
  const start = labelPassage(`${book}.${firstChapter}.${firstVerse}`, short);
  if (firstChapter !== lastChapter) return `${start}–${lastChapter}:${lastVerse}`;
  return lastVerse === firstVerse ? start : `${start}–${lastVerse}`;
}

export function strongCode(text) {
  const match = text.trim().match(/^([HG])0*(\d{1,5})([a-z])?$/i);
  return match ? `${match[1].toUpperCase()}${Number(match[2])}${(match[3] || '').toLowerCase()}` : null;
}

export function wikiLinks(text) {
  return [...text.matchAll(/\[\[([^\[\]\n]+)\]\]/g)].map((match) => match[1].trim()).filter(Boolean);
}

const requests = new Map();

export function readData(path) {
  if (!requests.has(path)) {
    const request = fetch(new URL(`data/${path}.json`, import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .catch((error) => {
        requests.delete(path);
        throw error;
      });
    requests.set(path, request);
  }
  return requests.get(path);
}
