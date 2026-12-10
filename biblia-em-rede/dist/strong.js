import { bookById, editions, readData } from './scripture.js';

const portuguese = {
  G26: 'Amor, afeição ou estima. O uso e o contexto indicam o tipo de amor em vista.',
  G1722: 'Em, dentro de, entre ou por meio de, conforme o contexto.',
  G746: 'Começo, origem ou princípio. Também pode indicar autoridade ou governo.',
  G1510: 'Ser ou estar. O contexto pode indicar existência ou condição.',
  G235: 'Mas, porém, contudo. Conjunção que introduz contraste ou ressalva.',
  G243: 'Outro, diferente, distinto. Adjetivo frequentemente usado como pronome.',
  G2316: 'Deus ou divindade. A referência precisa depende do contexto.',
  G2532: 'E, também, até mesmo. Conjunção que liga palavras ou orações.',
  G3056: 'Palavra, declaração, mensagem ou discurso. Em João 1, a Palavra é apresentada como preexistente e se faz carne.',
  G3588: 'Artigo definido. A tradução depende do gênero, número e uso na frase.',
  G4314: 'Para, em direção a, com ou junto de, dependendo da construção.',
  G5457: 'Luz ou claridade. Pode ser usada em sentido literal ou figurado.',
  G5485: 'Graça, favor, benevolência ou gratidão, conforme o contexto.',
  G2222: 'Vida. Pode indicar a vida em geral ou a vida vinculada a Deus.',
  H430: 'Deus, deus ou deuses, conforme o contexto. Em Gênesis 1:1, refere-se a Deus.',
  H1254: 'Criar ou formar. Em Gênesis 1:1, descreve o ato criador de Deus.',
  H2617: 'Bondade, misericórdia ou lealdade, frequentemente no contexto de um compromisso.',
  H3068: 'YHWH, o nome divino hebraico. Muitas traduções em português o apresentam como SENHOR.',
  H7225: 'Começo ou princípio. Em outros contextos, pode indicar a primeira parte ou o melhor de algo.',
  H7462: 'Pastorear, apascentar ou cuidar de um rebanho. Também empregado em sentido figurado.',
  H8064: 'Céus, céu ou firmamento, segundo o contexto.',
  H776: 'Terra, solo, território ou país, segundo o contexto.',
};

export function baseStrong(code) {
  return code.replace(/[a-z]$/, '');
}

function shard(code) {
  return `${code[0]}${Math.floor(Number(baseStrong(code).slice(1)) / 500)}`;
}

export function originalEdition(passage, edition) {
  const book = passage.split('.')[0];
  return bookById[book].testament === 'AT' ? 'MT' : editions[edition].greek;
}

export async function getOriginal(passage, edition) {
  const book = passage.split('.')[0];
  return readData(`original/${originalEdition(passage, edition)}/${book}`);
}

export async function getLexicon(code, edition) {
  const [definitions, concordance] = await Promise.all([
    readData(`lexicon/${shard(code)}`).catch(() => ({})),
    readData(`occurrences/${shard(code)}`).catch(() => ({})),
  ]);
  const base = baseStrong(code);
  const entries = definitions[base] || [];
  const entry = entries.find(([id]) => id === code) || entries[0];
  const id = entry?.[0] || code;
  const mode = code.startsWith('H') ? 'MT' : editions[edition].greek;
  const occurrences = concordance[code]?.[mode] || concordance[base]?.[mode] || [];
  return { entry, description: portuguese[base], occurrences, alternatives: entries.filter(([key]) => key !== id) };
}
