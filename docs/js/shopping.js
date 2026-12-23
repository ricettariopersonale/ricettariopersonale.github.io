// Lista della spesa: legge "Farina 00 250 g", "250 g di farina", "4 uova", "Sale q.b."…
// e somma le quantità dello stesso ingrediente quando arriva da ricette diverse.

// [forma canonica, plurale, varianti riconosciute]
const UNITS = [
  ['g', 'g', 'grammi|grammo|gr|g'],
  ['kg', 'kg', 'chilogrammi|chilogrammo|chili|chilo|kg'],
  ['mg', 'mg', 'mg'],
  ['ml', 'ml', 'millilitri|ml'],
  ['cl', 'cl', 'cl'],
  ['dl', 'dl', 'dl'],
  ['l', 'l', 'litri|litro|lt|l'],
  ['cucchiaino', 'cucchiaini', 'cucchiaini|cucchiaino'],
  ['cucchiaio', 'cucchiai', 'cucchiai|cucchiaio'],
  ['tazzina', 'tazzine', 'tazzine|tazzina'],
  ['tazza', 'tazze', 'tazze|tazza'],
  ['bicchiere', 'bicchieri', 'bicchieri|bicchiere'],
  ['pizzico', 'pizzichi', 'pizzichi|pizzico'],
  ['spicchio', 'spicchi', 'spicchi|spicchio'],
  ['fettina', 'fettine', 'fettine|fettina'],
  ['fetta', 'fette', 'fette|fetta'],
  ['foglia', 'foglie', 'foglie|foglia'],
  ['rametto', 'rametti', 'rametti|rametto'],
  ['mazzetto', 'mazzetti', 'mazzetti|mazzetto'],
  ['costa', 'coste', 'coste|costa'],
  ['bustina', 'bustine', 'bustine|bustina'],
  ['vasetto', 'vasetti', 'vasetti|vasetto'],
  ['scatoletta', 'scatolette', 'scatolette|scatoletta'],
  ['confezione', 'confezioni', 'confezioni|confezione'],
];
const TO_BASE = { kg: ['g', 1000], mg: ['g', 0.001], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000] };
const FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const WORDS = { un: 1, uno: 1, una: 1, "un'": 1, mezzo: 0.5, mezza: 0.5 };

const U = `(${UNITS.map((u) => u[2]).join('|')})\\.?(?![\\p{L}\\d])`;
const N = String.raw`(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+\s*[½¼¾⅓⅔]|[½¼¾⅓⅔]|\d{1,3}(?:\.\d{3})+(?!\d)|\d+(?:[.,]\d+)?)`;
const RE_LEAD = new RegExp(`^${N}\\s*(?:${U})?\\s*(?:di\\s+|d['’]\\s*)?(\\p{L}.*)$`, 'iu');
const RE_WORD = new RegExp(`^(un['’]|una|uno|un|mezzo|mezza)\\s*(?<=['’]|\\s)(?:${U})?\\s*(?:di\\s+|d['’]\\s*)?(\\p{L}.*)$`, 'iu');
const RE_TAIL = new RegExp(`^(.*?[^\\s:,])[\\s:,]+${N}\\s*(?:${U})?$`, 'iu');

// Singolari e plurali più comuni, per non avere due righe per "uovo" e "uova".
const SAME = {
  uovo: 'uova', tuorlo: 'tuorli', albume: 'albumi', cipolla: 'cipolle', carota: 'carote', patata: 'patate',
  limone: 'limoni', arancia: 'arance', mela: 'mele', pera: 'pere', banana: 'banane', zucchina: 'zucchine',
  melanzana: 'melanzane', peperone: 'peperoni', pomodoro: 'pomodori', pomodorino: 'pomodorini',
  scalogno: 'scalogni', porro: 'porri', fungo: 'funghi', mandorla: 'mandorle', noce: 'noci',
};

function toNum(s) {
  s = s.trim();
  let m;
  if (FRAC[s]) return FRAC[s];
  if ((m = s.match(/^(\d+)\s*([½¼¾⅓⅔])$/))) return +m[1] + FRAC[m[2]];
  if ((m = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/))) return (+m[1] || 0) + m[2] / m[3];
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return +s.replace(/\./g, '');
  return parseFloat(s.replace(',', '.'));
}
function canonUnit(s) {
  if (!s) return '';
  s = s.toLowerCase();
  return UNITS.find((u) => u[2].split('|').includes(s))[0];
}
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function keyOf(name) {
  return plain(name).replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim()
    .split(' ').map((w) => SAME[w] || w).join(' ');
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// → { name, key, qty, unit, qb }. key vuota = riga non interpretata, da non sommare.
export function parseIngredient(line, factor = 1) {
  let s = line.replace(/\s+/g, ' ').trim();
  let qb = false;
  s = s.replace(/[\s,:(-]*(?<!più\s)\b(?:q\.\s?b\.?|qb|quanto basta)(?![\p{L}])\)?/iu, () => { qb = true; return ' '; })
    .replace(/^\s*(?:di|d['’])\s+/i, '').replace(/\s+/g, ' ').trim() || s;

  // Una nota finale tra parentesi non deve nascondere la quantità: "Uova 4 (medie)"
  const note = s.match(/^(.*\S)\s*(\([^()]*\))$/);
  const body = note ? note[1] : s;
  const tail = note ? ' ' + note[2] : '';

  let qty = null, unit = '', name = body, m;
  if (body.includes('+')) {
    // "2 uova + 1 tuorlo": resta com'è
  } else if ((m = body.match(RE_TAIL)) && toNum(m[2]) > 0 && !/^0\d/.test(m[2]) && !/(tipo|[\d]\s*[-–/x])$/i.test(m[1])) {
    [qty, unit, name] = [toNum(m[2]), canonUnit(m[3]), m[1]];
  } else if ((m = body.match(RE_LEAD))) {
    [qty, unit, name] = [toNum(m[1]), canonUnit(m[2]), m[3]];
  } else if ((m = body.match(RE_WORD))) {
    [qty, unit, name] = [WORDS[m[1].toLowerCase().replace('’', "'")], canonUnit(m[2]), m[3]];
  }
  name = cap(name.replace(/\s+n[.°]?$/i, '').replace(/[\s:,]+$/, '') + tail);

  if (qty != null) {
    qty *= factor;
    if (TO_BASE[unit]) { qty *= TO_BASE[unit][1]; unit = TO_BASE[unit][0]; }
  }
  const unread = qty == null && /[1-9½¼¾⅓⅔]/.test(name) && !/^\D*tipo \d$/i.test(name);
  return { name, key: unread ? '' : keyOf(name), qty, unit, qb, unread };
}

export function formatQty(qty, unit) {
  const f = (n, d) => String(+n.toFixed(d)).replace('.', ',');
  if (unit === 'g' || unit === 'ml') {
    if (qty >= 1000) return `${f(qty / 1000, 2)} ${unit === 'g' ? 'kg' : 'l'}`;
    return `${f(qty, qty < 10 ? 1 : 0)} ${unit}`;
  }
  const u = UNITS.find((x) => x[0] === unit);
  return f(qty, 2) + (u ? ' ' + (qty > 1 ? u[1] : u[0]) : '');
}

export function itemQty(item) {
  const sums = new Map();
  for (const p of item.parts) if (p.qty != null) sums.set(p.unit, (sums.get(p.unit) || 0) + p.qty);
  if (!sums.size) return item.parts.some((p) => p.qb) ? 'q.b.' : '';
  return [...sums].map(([u, q]) => formatQty(q, u)).join(' + ');
}

export const itemSources = (item) => [...new Set(item.parts.map((p) => p.title).filter(Boolean))];

// Aggiunge un ingrediente: si somma a quello già in lista, se non è già stato preso.
export function addToList(list, ing, from = {}, line = '') {
  const part = { qty: ing.qty, unit: ing.unit, qb: ing.qb, recipeId: from.id || '', title: from.title || '', line };
  const old = ing.key && list.find((x) => !x.done && x.key === ing.key);
  if (old) { old.parts.push(part); return old; }
  const item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: ing.name, key: ing.key, done: false, parts: [part] };
  list.push(item);
  return item;
}

// La riga di una ricetta è già tra le cose da prendere? (le voci della prima versione non hanno "line")
const isPart = (x, p, recipeId, line, key) => p.recipeId === recipeId && (p.line ? p.line === line : !!key && x.key === key);
export function inList(list, recipeId, line) {
  const { key } = parseIngredient(line);
  return list.some((x) => !x.done && x.parts.some((p) => isPart(x, p, recipeId, line, key)));
}
// Toglie solo la quota di quella ricetta: il resto della voce rimane.
export function removeFromList(list, recipeId, line) {
  const { key } = parseIngredient(line);
  return list.filter((x) => {
    if (x.done) return true;
    const n = x.parts.length;
    x.parts = x.parts.filter((p) => !isPart(x, p, recipeId, line, key));
    return x.parts.length === n || x.parts.length > 0;
  });
}

export function listText(list) {
  return 'Lista della spesa\n' + list.filter((x) => !x.done)
    .map((x) => { const q = itemQty(x); return `- ${x.name}${q ? ': ' + q : ''}`; }).join('\n');
}

// L'acqua del rubinetto non si compra: nella finestra parte non selezionata.
export const isTapWater = (ing) => /^acqua( (tiepida|fredda|calda|bollente|naturale|a temperatura ambiente))?$/.test(ing.key);
