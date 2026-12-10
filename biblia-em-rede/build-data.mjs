import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { books, editions, parsePassage, strongCode } from './dist/scripture.js';
import { parseTranslationFile } from './dist/translation-file.js';
import { wordKey, wordTokens } from './dist/word-alignment.js';
import { DatabaseSync } from 'node:sqlite';
import { markBookSpeech, spokenRanges } from './speech-marks.mjs';

const sources = resolve(process.argv[2] || '../biblia-fontes');
const destination = new URL('./dist/data/', import.meta.url);
const localDestination = new URL('./local-editions/', pathToFileURL(`${sources}/`));
const report = {};
const read = (file) => readFile(resolve(sources, file), 'utf8');
const save = async (path, value, root = destination) => {
  const output = new URL(`${path}.json`, root);
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, JSON.stringify(value));
};

const editorialHeadings = {
  'Gen.1.1': 'A criação', 'Gen.2.4': 'O jardim do Éden', 'Gen.3.1': 'A queda',
  'Ps.1.1': 'Dois caminhos', 'Ps.23.1': 'O Senhor é meu pastor',
  'Isa.53.1': 'O servo sofredor', 'Matt.5.1': 'O sermão do monte',
  'Matt.5.3': 'As bem-aventuranças', 'Matt.6.5': 'Como orar', 'Matt.6.9': 'A oração do Senhor',
  'John.1.1': 'A Palavra se fez carne', 'John.1.19': 'O testemunho de João Batista',
  'John.1.29': 'O Cordeiro de Deus', 'John.1.35': 'Os primeiros discípulos',
  'John.2.1': 'O casamento em Caná', 'John.2.13': 'Jesus no templo',
  'John.3.1': 'Jesus e Nicodemos', 'John.3.16': 'Deus amou o mundo',
  'John.4.1': 'Jesus e a mulher samaritana', 'Rom.8.1': 'A vida no Espírito',
  '1Cor.13.1': 'O amor', 'Heb.11.1': 'A fé', 'Rev.22.1': 'O rio da vida',
};

function cleanInline(text) {
  return text.replace(/\\([fx])\s[\s\S]*?\\\1\*/g, '')
    .replace(/\\rq\s+([^\\]*?)\s*\\rq\*/g, '')
    .replace(/\\\+?w\s+([^|\\]+)\|[^\\]*\\\+?w\*/g, '$1')
    .replace(/\\\+?[\w-]+\*/g, '')
    .replace(/\\\+?[\w-]+\s+/g, '')
    .replace(/\s+([,.;!?])/g, '$1').replace(/\s+/g, ' ').trim();
}

function splitPoetry(text, desiredLines) {
  const clauses = cleanInline(text).split(/(?<=[;:,.?!])\s+(?=[\p{L}])/u);
  if (clauses.length <= desiredLines) return clauses;
  return Array.from({ length: desiredLines }, (_, index) => clauses.slice(
    Math.round(index * clauses.length / desiredLines),
    Math.round((index + 1) * clauses.length / desiredLines),
  ).join(' '));
}

function parseBook(usfm, book, edition, poeticVerses) {
  const chapters = {};
  let chapter;
  let verse = '';
  let rows;
  let style = 'p';
  let nextBlock = true;
  const append = (kind, text, flags = '') => {
    const clean = cleanInline(text);
    if (!clean || !rows) return;
    const row = [kind, verse, clean, flags];
    if (text.includes('\\wj')) {
      const marked = text.replace(/\\\+?wj\*/g, '\uE001').replace(/\\\+?wj\s+/g, '\uE000');
      const ranges = spokenRanges(cleanInline(marked));
      if (ranges.length) row[5] = ranges;
    }
    rows.push(row);
  };

  for (const line of usfm.split(/\r?\n/)) {
    const marker = line.match(/^\\([a-z0-9]+)\s*(.*)$/);
    if (!marker) continue;
    const [, tag, text] = marker;
    if (tag === 'c') {
      chapter = Number(text.trim());
      rows = chapters[chapter] = [];
      verse = '';
      style = 'p';
      nextBlock = true;
      continue;
    }
    if (!rows) continue;
    if (/^(s\d*|ms\d*|d|sp)$/.test(tag)) {
      append('heading', text);
      nextBlock = true;
    } else if (tag === 'v') {
      const match = text.match(/^(\d+)(?:[-–](\d+))?\s+(.+)$/);
      if (!match) continue;
      const [, first, last, content] = match;
      verse = first;
      const heading = editorialHeadings[`${book.id}.${chapter}.${verse}`];
      if (heading) {
        append('heading', heading);
        nextBlock = true;
      }
      if (edition === 'blivre' && book.id === 'John' && chapter === 1 && ['6', '10', '14'].includes(verse)) nextBlock = true;
      const citation = /\\rq\s|\b(?:está escrito|escritura diz|como diz o profeta)\b/i.test(content) || /[“‘].*[”’].*\\x\s.*?\\xt\s/.test(content);
      const poeticLines = poeticVerses?.[chapter]?.[verse];
      const isPoetry = style.startsWith('q') || Boolean(poeticLines) || (edition === 'blivre' && ['Ps', 'Song', 'Lam'].includes(book.id));
      const speech = /^\\wj\s/.test(content) ? 'd' : '';
      if (citation || isPoetry && style.startsWith('q')) {
        append(style, content, `${nextBlock ? 'b' : ''}v${citation ? 'c' : ''}${speech}`);
      } else if (isPoetry) {
        const lines = splitPoetry(content, Math.max(2, poeticLines?.length || 0));
        append(poeticLines?.[0] || 'q1', lines[0], `${nextBlock ? 'b' : ''}v${speech}`);
        for (const [index, other] of lines.slice(1).entries()) append(poeticLines?.[index + 1] || 'q2', other);
      } else {
        append(style, content, `${nextBlock ? 'b' : ''}v${speech}`);
      }
      if (last) rows.at(-1)[4] = last;
      nextBlock = false;
    } else if (/^(p[ic]?\d*|m[i]?|nb|q\d*|li\d*)$/.test(tag)) {
      style = tag;
      nextBlock = !tag.startsWith('q');
      if (verse && text.trim()) append(style, text, `${nextBlock ? 'b' : ''}${/\\rq\s|[“‘].*[”’].*\\x\s.*?\\xt\s/.test(text) ? 'c' : ''}`);
    } else if (tag === 'b') {
      append('break', ' ' + '\u00b7');
      nextBlock = true;
    }
  }
  return chapters;
}

const verseSets = {};
const poetryTemplates = {};
const speechTemplates = {};
for (const edition of ['bpm', 'blivre', 'alm1911', 'onbv', 'blt', 'tft', 'ara', 'arc', 'naa']) {
  const metadata = editions[edition];
  const fromJson = metadata.local || edition === 'alm1911';
  let plain;
  let files;
  try {
    if (fromJson) plain = parseTranslationFile(JSON.parse((await read(`${metadata.short}.json`)).replace(/^\uFEFF/, '')));
    else files = await readdir(resolve(sources, `${edition}-usfm`));
  } catch (error) {
    if (metadata.local && error.code === 'ENOENT') continue;
    throw error;
  }
  const root = metadata.local ? localDestination : destination;
  const index = {};
  const search = [];
  const found = new Set();
  for (const book of books) {
    if (metadata.testament && metadata.testament !== book.testament) continue;
    const file = files?.find((name) => name.includes(`-${book.usfm}por`));
    if (!fromJson && !file) throw new Error(`Livro não encontrado: ${edition} ${book.id}`);
    let chapters;
    if (fromJson) {
      chapters = Object.fromEntries(Object.entries(plain[book.id]).map(([chapter, verses]) => [chapter,
        Object.entries(verses).flatMap(([verse, text], index) => {
          const ref = `${book.id}.${chapter}.${verse}`;
          const heading = editorialHeadings[ref];
          const poetic = poetryTemplates[book.id]?.[chapter]?.[verse];
          const lines = poetic?.length ? splitPoetry(text, Math.max(2, poetic.length)) : [text];
          const tags = `${index === 0 || heading || index % 5 === 0 && !poetic ? 'b' : ''}v${/\b(?:está escrito|escritura diz|como diz o profeta)\b/i.test(text) ? 'c' : ''}`;
          const content = lines.map((line, n) => [poetic?.[n] || (poetic ? 'q2' : 'p'), verse, line, n === 0 ? tags : '']);
          return heading ? [['heading', '', heading, ''], ...content] : content;
        }),
      ]));
    } else {
      chapters = parseBook(await read(`${edition}-usfm/${file}`), book, edition, ['blivre', 'onbv', 'blt', 'tft'].includes(edition) ? poetryTemplates[book.id] : null);
    }
    if (!Object.keys(chapters).length) throw new Error(`Livro vazio: ${edition} ${book.id}`);
    if (book.testament === 'NT') {
      if (edition === 'bpm') speechTemplates[book.id] = markBookSpeech(chapters);
      else markBookSpeech(chapters, speechTemplates[book.id]);
    }
    if (edition === 'bpm') {
      poetryTemplates[book.id] = {};
      for (const [chapter, rows] of Object.entries(chapters)) {
        const verses = {};
        for (const [style, verse] of rows) if (style.startsWith('q')) (verses[verse] ||= []).push(style);
        if (Object.keys(verses).length) poetryTemplates[book.id][chapter] = verses;
      }
    }
    index[book.id] = Object.fromEntries(Object.entries(chapters).map(([n, rows]) => {
      const verses = {};
      for (const [style, verse, text, flags, last] of rows) {
        if (style === 'heading' || style === 'break' || !verse) continue;
        verses[verse] = `${verses[verse] || ''} ${text}`.trim();
        for (let alias = Number(verse) + 1; alias <= Number(last); alias++) verses[alias] = verses[verse];
      }
      for (const verse of Object.keys(verses)) found.add(`${book.id}.${n}.${verse}`);
      return [n, verses];
    }));
    await save(`${edition}/${book.id}`, chapters, root);
    search.push(...Object.entries(index[book.id]).flatMap(([chapter, verses]) => Object.entries(verses).map(([verse, text]) => [`${book.id}.${chapter}.${verse}`, text])));
  }
  const chapterList = Object.fromEntries(Object.entries(index).map(([book, chapters]) => [book, Object.fromEntries(Object.entries(chapters).map(([n, verses]) => [n, Object.keys(verses).map(Number)]))]));
  await save(`index/${edition}`, chapterList, root);
  await save(`search/${edition}`, search, root);
  verseSets[edition] = found;
  report[edition] = found.size;
}

const references = {};
const refPattern = /^[1-3]?[A-Za-z]+\.\d+\.\d+$/;
for (const line of (await read('cross_references.txt')).split(/\r?\n/)) {
  const [from, to, votes] = line.split('\t');
  if (!refPattern.test(from) || !to) continue;
  const [start, end = ''] = to.split('-');
  if (!refPattern.test(start)) continue;
  const [book] = from.split('.');
  ((references[book] ||= {})[from] ||= []).push([start, Number(votes), end]);
}
let total = 0;
for (const book of books) {
  const rows = references[book.id] || {};
  for (const refs of Object.values(rows)) {
    refs.sort((first, second) => second[1] - first[1]);
    total += refs.length;
  }
  await save(`refs/${book.id}`, rows);
}
report.references = total;

const original = {};
const occurrences = {};
const options = ['TR', 'NA28'];
const shard = (code) => `${code[0]}${Math.floor(Number(code.match(/\d+/)[0]) / 500)}`;
const baseCode = (code) => code?.replace(/[a-z]$/, '');
for (const file of (await readdir(sources)).filter((name) => /^TA[GH][NO]T-.+\.tsv$/.test(name))) {
  const greek = file.startsWith('TAGNT');
  for (const line of (await read(file)).split(/\r?\n/)) {
    const columns = line.split('\t');
    const match = columns[0].match(/^([1-3]?[A-Z][a-zA-Z]*\.\d+\.\d+)(?:\([^)]*\))?#(\d+)[a-z]?=(\S+)/);
    if (!match || !columns[1]) continue;
    const passage = parsePassage(match[1]);
    if (!passage) continue;
    const [book] = passage.split('.');
    const codes = greek ? [...new Set([strongCode(columns[3]?.split('=')[0] || ''), strongCode(columns[12] || '')].filter(Boolean))]
      : [...new Set([...columns[4].matchAll(/H\d{4,5}[A-Z]?/g)].map(([code]) => strongCode(code)))];
    const chosen = greek ? options.filter((option) => columns[5]?.includes(option)) : ['MT'];
    if (!greek && !/^(?:L|Q|Q\()/i.test(match[3])) continue;
    if (!greek && match[1].endsWith('.0')) continue;
    const wordMatch = greek ? columns[1].match(/^(.*?)\s*\(([^()]*)\)\s*$/) : null;
    const word = greek ? (wordMatch?.[1] || columns[1]) : columns[1].replace(/[\\/]/g, '');
    const transliteration = greek ? (wordMatch?.[2] || '') : columns[2];
    const gloss = cleanInline((greek ? columns[2] : columns[3]).replace(/<\/?[a-z]+>/gi, ''));
    const row = [word, transliteration, gloss, codes, greek ? 1 : columns[5]?.startsWith('A') ? 2 : 0];
    for (const edition of chosen) {
      const target = (((original[edition] ||= {})[book] ||= {})[passage] ||= {});
      const existing = target[match[2]];
      if (!existing || !greek && match[3].startsWith('Q')) target[match[2]] = row;
    }
  }
}
for (const [edition, contents] of Object.entries(original)) {
  report[edition] = 0;
  for (const [book, passages] of Object.entries(contents)) {
    for (const [passage, words] of Object.entries(passages)) {
      const ordered = Object.entries(words).sort(([first], [second]) => Number(first) - Number(second)).map(([, word]) => word);
      passages[passage] = ordered;
      if (!verseSets.blivre.has(passage) && !verseSets.bpm.has(passage)) continue;
      report[edition]++;
      const codes = new Set(ordered.flatMap((word) => word[3]).flatMap((code) => [code, baseCode(code)]));
      for (const code of codes) (((occurrences[shard(code)] ||= {})[code] ||= {})[edition] ||= []).push(passage);
    }
    await save(`original/${edition}/${book}`, passages);
  }
}

const lexicon = {};
for (const file of ['TBESH.tsv', 'TBESG.tsv']) {
  for (const line of (await read(file)).split(/\r?\n/)) {
    const [base, relation, related, lemma, transliteration, grammar, gloss, definition] = line.split('\t');
    if (!/^[GH]\d+$/.test(base) || !lemma || !relation) continue;
    const code = strongCode(relation.split(' ')[0]);
    if (!code) continue;
    const clean = (definition || '').replace(/<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/\n{2,}/g, '\n').trim();
    const hints = [...new Set((related?.match(/[GH]\d{4,5}[A-Z]?/g) || []).map(strongCode))].filter((item) => item !== code);
    if (code === 'G235') hints.push('G243');
    const bucket = lexicon[shard(code)] ||= {};
    const row = [code, lemma, transliteration, grammar, gloss, clean, hints];
    (bucket[baseCode(code)] ||= []).push(row);
  }
}
for (const [key, entries] of Object.entries(lexicon)) await save(`lexicon/${key}`, entries);
for (const [key, entries] of Object.entries(occurrences)) await save(`occurrences/${key}`, entries);
report.lexicon = Object.values(lexicon).reduce((sum, entries) => sum + Object.keys(entries).length, 0);

if ((await readdir(sources)).includes('ARA-strong.mybible')) {
  const db = new DatabaseSync(resolve(sources, 'ARA-strong.mybible'), { readOnly: true });
  const verses = db.prepare('SELECT Chapter, Verse, Scripture FROM Bible WHERE Book = ? ORDER BY Chapter, Verse');
  let totalAligned = 0;
  for (const [bookIndex, book] of books.entries()) {
    const result = {};
    for (const row of verses.iterate(bookIndex + 1)) {
      const inline = row.Scripture.replace(/<TS\d*>[\s\S]*?<Ts>/g, '').replace(/<RF[^>]*>[\s\S]*?<Rf>/g, '');
      const words = [];
      const tags = {};
      for (const item of inline.matchAll(/<W([HG]\d+)>|<[^>]+>|([^<]+)/g)) {
        const [, code, text] = item;
        if (text) words.push(...wordTokens(text.replace(/&(?:quot|apos|nbsp|amp|lt|gt|#\d+);/g, ' ')).map(([word]) => wordKey(word)));
        if (!code || !words.length) continue;
        const number = Number(code.slice(1));
        if (number < 1 || number > (code[0] === 'H' ? 8674 : 5624)) continue;
        const codes = tags[words.length - 1] ||= [];
        const id = strongCode(code);
        if (!codes.includes(id)) codes.push(id);
      }
      if (!Object.keys(tags).length) continue;
      result[`${book.id}.${row.Chapter}.${row.Verse}`] = [words, tags];
      totalAligned++;
    }
    await save(`alignment/${book.id}`, result, localDestination);
  }
  db.close();
  report.alignment = totalAligned;
}
console.log(report);
