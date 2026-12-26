// Чистые функции нормализации адресов и сопоставления с OSM-индексом.
// Используются и сборщиком индекса (build-geo-index.mjs), и геокодером (geo.mjs).

export function baseNorm(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`„“”]/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/([а-яa-z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normRu(s) {
  return baseNorm(s)
    .replace(/(\d+)\s*[-–—]?\s*й(?=\s|$|[.,)])/g, '$1')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();
}

export const STREET_TYPE_WORDS = new Set([
  'улица', 'ул', 'проспект', 'пр', 'т', 'кт', 'переулок', 'пер', 'бульвар', 'б', 'р',
  'шоссе', 'тракт', 'набережная', 'наб', 'проезд', 'площадь', 'пл', 'аллея', 'тупик',
]);

export function streetNameTokens(raw) {
  const all = normRu(raw).split(' ').filter(Boolean);
  const filtered = all.filter((t) => !STREET_TYPE_WORDS.has(t));
  if (filtered.length) return filtered;
  if (all.includes('набережная')) return ['набережная'];
  return all;
}

export function streetKey(tokens) {
  return tokens.join(' ');
}

const NAMED_STOP = new Set([
  'дом', 'д', 'кв', 'ул', 'улица', 'пер', 'пр', 'проспект', 'стр', 'строение', 'этаж',
  'пом', 'помещение', 'оф', 'офис', 'пав', 'павильон', 'магазин', 'маг', 'тц', 'тк',
  'трц', 'трк', 'тд', 'город', 'г', 'пос', 'поселок', 'село', 'с', 'район', 'тер',
  'территория', 'корп', 'корпус', 'лит', 'литера', 'блок', 'секция', 'здание', 'в', 'на', 'и',
]);

const MICRO = '(?:микрорайон|мкр\\.?|мкр-н|мкр-он|мкрн|м-н)';

/** Канонический ключ квартала/микрорайона по его названию из OSM: "76-й квартал" -> "кв:76", "микрорайон 7А" -> "мкр:7а" */
export function placeKeyFromName(name) {
  const s = normRu(name);
  let m;
  if ((m = s.match(new RegExp(`(?:^|\\s)${MICRO}\\s+(\\d+[а-яa-z]?)\\s+([а-я][а-я]+)(?:\\s|$)`)))) {
    return { key: `мкр:${m[1]} ${m[2]}`, kind: 'micro' };
  }
  if ((m = s.match(new RegExp(`(?:^|\\s)([а-я][а-я]+)\\s+(\\d+[а-яa-z]?)\\s+${MICRO}(?:\\s|$)`)))) {
    return { key: `мкр:${m[2]} ${m[1]}`, kind: 'micro' };
  }
  if ((m = s.match(new RegExp(`(?:^|\\s)(\\d+[а-яa-z]?)\\s+([а-я][а-я]+)\\s+${MICRO}(?:\\s|$)`)))) {
    return { key: `мкр:${m[1]} ${m[2]}`, kind: 'micro' };
  }
  if ((m = s.match(/(?:^|\s)(\d+[а-яa-z]?)\s+квартал(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)квартал\s+(\d+[а-яa-z]?)(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)кв\s+л\s+(\d+[а-яa-z]?)(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)(\d+[а-яa-z]?)\s+кв\s+л(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)квартал\s+([а-я])(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)([а-я])\s+квартал(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)кв\s+л\s+([а-я])(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(/(?:^|\s)([а-я])\s+кв\s+л(?:\s|$)/))) return { key: `кв:${m[1]}`, kind: 'quarter' };
  if ((m = s.match(new RegExp(`(?:^|\\s)${MICRO}\\s*(\\d+[а-яa-z]?)(?:\\s|$)`)))) return { key: `мкр:${m[1]}`, kind: 'micro' };
  if ((m = s.match(new RegExp(`(?:^|\\s)(\\d+[а-яa-z]?)\\s+${MICRO}(?:\\s|$)`)))) return { key: `мкр:${m[1]}`, kind: 'micro' };
  if ((m = s.match(new RegExp(`(?:^|\\s)${MICRO}\\s+([а-я][а-я]+)(?:\\s+([а-я][а-я]+))?`)))) {
    const w2 = m[2];
    const nm = w2 && !NAMED_STOP.has(w2) ? `${m[1]} ${w2}` : m[1];
    return { key: `мкр:${nm}`, kind: 'micro' };
  }
  if ((m = s.match(new RegExp(`(?:^|\\s)([а-я][а-я]+)(?:\\s+([а-я][а-я]+))?\\s+${MICRO}(?:$|\\s)`)))) {
    const w2 = m[2];
    const nm = w2 && !NAMED_STOP.has(w2) ? `${m[1]} ${w2}` : m[1];
    return { key: `мкр:${nm}`, kind: 'micro' };
  }
  return null;
}

function foldQuotedHouseLetter(raw) {
  return String(raw ?? '')
    .replace(/(\d+)\s*[«»"'`„“”]\s*([а-яёa-z])\s*[«»"'`„“”]/giu, '$1$2')
    .replace(/(\d+)\s*[«»"'`„“”]\s*([а-яёa-z])(?=\s*(?:микрорайон|мкр|квартал|кв))/giu, '$1$2');
}

/**
 * Ищет квартал/микрорайон в тексте адреса.
 * Возвращает { key, kind, houseAlt?, named? }.
 */
export function extractQuarter(address) {
  const raw = foldQuotedHouseLetter(address);
  const s = baseNorm(raw)
    .replace(/(\d+)\s*[-–—]?\s*й(?=\s|$|[.,)])/g, '$1')
    .replace(/\bкв\.\s*л\b/g, 'кв-л');
  let m;

  if ((m = s.match(/(?:^|[\s,])(\d+[а-яa-z]?)\s*[-–—]?\s*квартал(?=$|[\s,.;)])/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }
  if ((m = s.match(/(?:^|[\s,])квартал\s*[-–—]?\s*(\d+[а-яa-z]?)(?:\s*[-–—]\s*(\d+[а-яa-z]?))?/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter', houseAlt: m[2] || null };
  }
  if ((m = s.match(/(?:^|[\s,])кв\s*[-–—]?\s*л\.?\s*(\d+[а-яa-z]?)/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }
  if ((m = s.match(/(?:^|[\s,])(\d+[а-яa-z]?)\s*[-–—]?\s*кв\s*[-–—]?\s*л(?=$|[\s,.;)])/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }
  if ((m = s.match(/(?:^|[\s,])квартал\s*[-–—]?\s*([а-я])(?=$|[\s,.;)])/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }
  if ((m = s.match(/(?:^|[\s,])([а-я])\s*[-–—]?\s*квартал(?=$|[\s,.;)])/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }
  if ((m = s.match(/(?:^|[\s,])кв\s*[-–—]?\s*л\.?\s*([а-я])(?=$|[\s,.;)])/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }
  if ((m = s.match(/(?:^|[\s,])([а-я])\s*[-–—]?\s*кв\s*[-–—]?\s*л(?=$|[\s,.;)])/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter' };
  }

  const microAfter = new RegExp(`(?:^|[\\s,])${MICRO}\\s*[-–—]?\\s*(\\d+[а-яa-z]?)(?=$|[\\s,.;)])`);
  if ((m = s.match(microAfter))) return { key: `мкр:${m[1]}`, kind: 'micro' };
  const microBefore = new RegExp(`(?:^|[\\s,])(\\d+[а-яa-z]?)\\s*[-–—]?\\s*(?:й\\s*)?${MICRO}(?=$|[\\s,.;)])`);
  if ((m = s.match(microBefore))) return { key: `мкр:${m[1]}`, kind: 'micro' };
  const microBeforeLetter = new RegExp(`(?:^|[\\s,])(\\d+)\\s+([а-яa-z])\\s*[-–—]?\\s*(?:й\\s*)?${MICRO}(?=$|[\\s,.;)])`);
  if ((m = s.match(microBeforeLetter))) return { key: `мкр:${m[1]}${m[2]}`, kind: 'micro' };

  // именованный микрорайон: «микрорайон Юбилейный», «Юбилейный микрорайон», «микрорайон новый 4»
  const namedRe = /(?:^|[\s,])(?:микрорайон|мкр\.?|мкр-н|мкр-он|м-н)\s*([а-яё]+)(?:\s+(\d+[а-яa-z]?(?:\/[0-9а-яa-z]+)?|[а-яё]+))?/iu;
  for (const m of raw.matchAll(new RegExp(namedRe.source, 'giu'))) {
    const w1 = m[1].toLowerCase().replace(/ё/g, 'е');
    const w2 = m[2] ? m[2].toLowerCase().replace(/ё/g, 'е') : null;
    if (NAMED_STOP.has(w1)) continue;
    if (w2 && !NAMED_STOP.has(w2)) {
      if (/^\d/.test(w2)) {
        const num = w2.match(/^\d+[а-яa-z]?/)[0];
        return { key: `мкр:${num} ${w1}`, kind: 'micro', named: true, altKey: `мкр:${w1}`, altHouse: w2 };
      }
      return { key: `мкр:${w1} ${w2}`, kind: 'micro', named: true };
    }
    return { key: `мкр:${w1}`, kind: 'micro', named: true };
  }
  const namedRevRe = /(?:^|[\s,])([а-яё]+)(?:\s+(\d+[а-яa-z]?(?:\/[0-9а-яa-z]+)?|[а-яё]+))?\s+(?:микрорайон|мкр\.?|мкр-н|мкр-он|м-н)(?=$|[\s,.;)])/iu;
  const mRev = raw.match(namedRevRe);
  if (mRev) {
    const w1 = mRev[1].toLowerCase().replace(/ё/g, 'е');
    const w2 = mRev[2] ? mRev[2].toLowerCase().replace(/ё/g, 'е') : null;
    if (!NAMED_STOP.has(w1)) {
      let nm = w1;
      if (w2 && !NAMED_STOP.has(w2)) nm = /^\d/.test(w2) ? `${w2.match(/^\d+[а-яa-z]?/)[0]} ${w1}` : `${w1} ${w2}`;
      return { key: `мкр:${nm}`, kind: 'micro', named: true };
    }
  }

  // сокращённая запись «75-1-31» (квартал-дом-квартира) в конце адреса
  if ((m = s.match(/(?:^|[\s,])(\d{1,3})-(\d{1,2})(?:-\d+[а-яa-z]?)?\s*\.?$/))) {
    return { key: `кв:${m[1]}`, kind: 'quarter', houseAlt: m[2], shorthand: true };
  }
  return null;
}

export function normHouse(h) {
  return String(h || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[№.]/g, '')
    .replace(/[abcekmhopxty]/g, (ch) => ({ a: 'а', b: 'в', c: 'с', e: 'е', k: 'к', m: 'м', h: 'н', o: 'о', p: 'р', x: 'х', t: 'т', y: 'у' }[ch]));
}

export function houseVariants(h) {
  const out = [h];
  const add = (v) => {
    if (v && !out.includes(v)) out.push(v);
  };
  if (h.includes('/')) {
    add(h.replace(/\//g, ''));
    add(h.replace(/\//g, '-'));
    add(h.split('/')[0]);
  }
  if (h.includes('-')) add(h.replace(/-/g, ''));
  return out;
}

const UNIT_OR_STREET = /^(?:этаж|этажа|подъезд|офис|оф\b|помещ|пав\b|пав\.|павильон|кв\b|кв\.|квартира|лит\b|лит\.|корп|блок|секц|зал|ряд|место|комнат|м\b|лет|год|года|месяц|км\b|ул\b|ул\.|улица|пр\b|пр\.|пр-т|пр-кт|проспект|пер\b|пер\.|переулок|б-р|бульвар|тракт|шоссе|наб\b|наб\.|набережная|проезд|микрорайон|мкр|мкр-н|мкр-он|м-н|квартал|кв-л|площадь|пл\b|мая|июня|июля|сентября|октября|ноября|декабря|января|февраля|марта|апреля|августа|дом\b|дом\.|д\b|г\b|город|район|тер\b|тер\.|территория)/;

/** Извлекает номер дома из адреса. Возвращает { house: string|null, explicit: boolean } */
export function extractHouse(address) {
  const s = baseNorm(foldQuotedHouseLetter(address));
  let m;

  const marker = /(?<![\p{L}])(?:дом\.?|д\.|д(?=\s)|строение|стр\.?)\s*№?\s*(\d+[а-яa-z]?(?:\s*\/\s*[0-9а-яa-z]+)?)(?![\p{L}\d])/gu;
  m = marker.exec(s);
  if (m) return { house: normHouse(m[1]), explicit: true };

  for (const segRaw of s.split(/[,;]/)) {
    const seg = segRaw.replace(/\([^)]*\)/g, ' ').trim();
    m = seg.match(/^(\d+[а-яa-z]?(?:\s*\/\s*[0-9а-яa-z]+)?)(?=[.\s]|$)/);
    if (!m) continue;
    // «75-1-31» — обрабатывается как квартал-дом
    if (/^\d{1,3}-\d{1,2}(?:-\d+[а-яa-z]?)?$/.test(seg)) continue;
    const after = seg.slice(m[1].length);
    if (after.startsWith('.')) {
      // «9а. 1 этаж» — дом 9а; но «2. этаж» не бывает
      return { house: normHouse(m[1]), explicit: false };
    }
    const rest = after.trim();
    if (rest && UNIT_OR_STREET.test(rest)) continue;
    return { house: normHouse(m[1]), explicit: false };
  }
  return { house: null, explicit: false };
}

const FWD_TYPE =
  '(?:улица|улиц\\.|ул\\.|ул(?=[\\s,])|проспект|просп\\.|пр-кт|пр-т|пр\\.|пр(?=[\\s,])|переулок|пер\\.|пер(?=[\\s,])|бульвар|б-р\\.|б-р(?=[\\s,])|шоссе|тракт|набережная|наб\\.|наб(?=[\\s,])|проезд|площадь|пл\\.|пл(?=[\\s,]))';
const REV_TYPE =
  '(?:проспект|переулок|бульвар|набережная|улица|пр-кт|пр-т|ул\\.|ул|пер\\.|пер|б-р\\.?|наб\\.|наб)';

const NAME_STOP = new Set([
  'дом', 'д', 'кв', 'этаж', 'этажа', 'эт', 'пом', 'помещение', 'оф', 'офис', 'пав', 'павильон',
  'тц', 'трц', 'трк', 'тк', 'тд', 'твк', 'тоц', 'ток', 'мфк', 'бц', 'маг', 'магазин', 'салон',
  'здание', 'рынок', 'база', 'корп', 'корпус', 'стр', 'строение', 'лит', 'литера', 'тер',
  'территория', 'район', 'мкр', 'микрорайон', 'мкр-н', 'мкр-он', 'квартал', 'кв-л', 'мо',
  'режим', 'часы', 'время', 'вход', 'слева', 'справа', 'рядом', 'напротив', 'цокольный',
  'подвал', 'пристройка', 'отдельностоящее', 'второй', 'первый', 'третий', 'четвертый', 'этаже',
]);

const HOUSE_TOKEN = /^(\d+[а-яa-z]?(?:\/[0-9а-яa-z]+)?)$/;
const HOUSE_DASH_TOKEN = /^(\d+[а-яa-z]?)(?:-\d+[а-яa-z]?)+$/;
const HOUSE_PREFIX_TOKEN = /^(?:дом|д|стр|строение)\.?(\d+[а-яa-z]?(?:\/[0-9а-яa-z]+)?)$/;

function cleanStreetWords(raw) {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  const kept = [];
  let inlineHouse = null;
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[.,;:]+$/g, '');
    if (!w) continue;
    const lw = w.toLowerCase();
    const pref = lw.match(HOUSE_PREFIX_TOKEN);
    if (pref) {
      inlineHouse = normHouse(pref[1]);
      break;
    }
    if (NAME_STOP.has(lw)) break;
    const full = lw.match(HOUSE_TOKEN);
    if (full && (kept.length > 0 || /[а-яa-z/]/.test(full[1]))) {
      const next = words[i + 1] ? words[i + 1].replace(/[.,;:]+$/g, '').toLowerCase() : '';
      // «18 а» — число и отдельная буква
      if (/^\d+$/.test(full[1]) && next && /^[а-яa-z]$/.test(next) && !NAME_STOP.has(next)) {
        inlineHouse = normHouse(full[1] + next);
      } else {
        inlineHouse = normHouse(full[1]);
      }
      break;
    }
    const dash = lw.match(HOUSE_DASH_TOKEN);
    if (dash) {
      inlineHouse = normHouse(dash[1]);
      break;
    }
    kept.push(w);
  }
  if (!kept.length) return null;
  const name = kept.join(' ').replace(/[.,;:]+$/g, '').trim();
  if (name.length < 2) return null;
  return { name, inlineHouse };
}

/**
 * Кандидаты улиц из адреса: { typed: [{name, inlineHouse}], plain: [{name, inlineHouse}] }
 */
export function extractStreetCandidates(address, cityNames = []) {
  const s = baseNorm(address);
  const typed = [];
  const plain = [];
  const seen = new Set();

  const push = (list, name, inlineHouse) => {
    const key = name.toLowerCase() + '|' + (inlineHouse || '');
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ name, inlineHouse });
  };

  // 1) «ул. Карла Маркса», «пр-кт Космонавтов», «ул, Марата»
  const fwdRe = new RegExp(`(?<![\\p{L}])(${FWD_TYPE})\\s*[.,]?\\s*,?\\s*([^,;\\n()]+)`, 'gu');
  for (const m of s.matchAll(fwdRe)) {
    const cleaned = cleanStreetWords(m[2]);
    if (cleaned) push(typed, cleaned.name, cleaned.inlineHouse);
  }

  // 2) «Волжская ул.», «Комсомольский проспект»
  for (const segRaw of s.split(/[,;]/)) {
    const seg = segRaw.replace(/\([^)]*\)/g, ' ').trim();
    const revRe = new RegExp(`^([а-яёa-z][а-яёa-z0-9.\\-\\s]+?)\\s+(${REV_TYPE})(?=$|[\\s,.])`, 'i');
    const m = seg.match(revRe);
    if (m) {
      const cleaned = cleanStreetWords(m[1]);
      if (cleaned) push(typed, cleaned.name, null);
    }
  }

  // 3) сегменты без ключевого слова: «Советская, 128», «Карла Маркса, дом 1», «Партизанская 13»
  const cityNorm = new Set(cityNames.map((c) => normRu(c)));
  for (const segRaw of s.split(/[,;]/)) {
    let seg = segRaw.replace(/\([^)]*\)/g, ' ').trim();
    seg = seg.replace(/^(?:г\.\s*|город\s+|п\.\s*|пос\.\s*|поселок\s+|посёлок\s+|рп\.\s*|р\.\s*п\.\s*|с\.\s*)/i, '').trim();
    if (!seg) continue;
    let inlineHouse = null;
    let m = seg.match(/^([а-яёa-z][а-яёa-z.\-\s]+?)\s+(\d+[а-яa-z]?(?:\s*\/\s*[0-9а-яa-z]+)?)\s*$/iu);
    if (m) {
      seg = m[1].trim();
      inlineHouse = normHouse(m[2]);
    }
    if (!/^[а-яёa-z][а-яёa-z.\-\s]+$/i.test(seg)) continue;
    const words = seg.split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 5) continue;
    if (words.some((w) => NAME_STOP.has(w.toLowerCase().replace(/[.,]+$/g, '')))) continue;
    if (seg.length < 3) continue;
    const nr = normRu(seg);
    if (!nr || cityNorm.has(nr)) continue;
    push(plain, seg, inlineHouse);
  }

  return { typed, plain };
}

const ORDINAL = new Set(['я', 'й', 'а', 'е', 'и', 'о', 'у']);

function lcp(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

function tokEq(c, s) {
  if (c === s) return 2;
  const cSingle = c.length === 1;
  const sSingle = s.length === 1;
  if (cSingle && !ORDINAL.has(c) && !sSingle && s.startsWith(c)) return 1.1;
  if (sSingle && !ORDINAL.has(s) && !cSingle && c.startsWith(s)) return 1.0;
  if (cSingle || sSingle) return 0;
  if (c.length < 3 || s.length < 3) return 0;
  const p = lcp(c, s);
  const maxLen = Math.max(c.length, s.length);
  if (p >= 4 && maxLen - p <= 3) return 1.4;
  if (p >= 3 && maxLen - p <= 2) return 1.2;
  return 0;
}

function matchTokensInOrder(C, S) {
  let si = 0;
  let score = 0;
  for (const c of C) {
    let found = false;
    for (let j = si; j < S.length; j++) {
      const sc = tokEq(c, S[j]);
      if (sc > 0) {
        score += sc;
        si = j + 1;
        found = true;
        break;
      }
    }
    if (!found) return 0;
  }
  const extra = S.length - C.length;
  return score - extra * 0.12;
}

export function minStreetScore(nTokens) {
  if (nTokens <= 1) return 1.3;
  return 1.8 + (nTokens - 1) * 0.8;
}

/** Лучшее совпадение кандидата с улицей из индекса. Возвращает {street, score} | null */
export function matchStreet(index, candidateName) {
  const tokens = streetNameTokens(candidateName);
  if (!tokens.length) return null;
  const key = streetKey(tokens);
  const byKey = index.streetsByKey;
  if (byKey && byKey.has(key)) return { street: byKey.get(key), score: 10 };
  let best = null;
  let bestScore = 0;
  for (const st of index.streets) {
    let sc = matchTokensInOrder(tokens, st.tokens);
    if (sc <= 0 && st.tokens.length < tokens.length && tokens.length - st.tokens.length <= 1) {
      // кандидат содержит лишнее слово: «максима горького» → улица «горького»
      const sub = matchTokensInOrder(st.tokens, tokens);
      if (sub > 0) sc = sub - 0.45 * (tokens.length - st.tokens.length);
    }
    if (sc <= 0) continue;
    if (sc < minStreetScore(Math.min(tokens.length, st.tokens.length))) continue;
    if (sc > bestScore || (sc === bestScore && best && st.tokens.length < best.tokens.length)) {
      bestScore = sc;
      best = st;
    }
  }
  if (!best) return null;
  return { street: best, score: bestScore };
}

/** Объединяет typed и plain кандидатов в порядке приоритета */
export function matchBestStreet(index, cands) {
  for (const list of [cands.typed, cands.plain]) {
    let best = null;
    for (const c of list) {
      const r = matchStreet(index, c.name);
      if (!r) continue;
      const total = r.score + (c.inlineHouse ? 0.1 : 0);
      if (!best || total > best.total) best = { ...r, total, inlineHouse: c.inlineHouse };
    }
    if (best) return best;
  }
  return null;
}

const POI_STOP = new Set(['тц', 'трц', 'трк', 'тк', 'тд', 'твк', 'тоц', 'ток', 'мфк', 'бц', 'тк', 'магазин', 'маг', 'салон', 'парк', 'отель', 'гостиница', 'рынок', 'база', 'здание', 'территория', 'тер']);

/** Кандидаты-ориентиры (ТЦ, ТК, парки, острова, цитаты в кавычках) */
export function extractLandmarkCandidates(address) {
  const raw = String(address ?? '');
  const out = [];
  const seen = new Set();
  const add = (name) => {
    const n = normRu(name);
    if (!n || n.length < 3) return;
    if (seen.has(n)) return;
    seen.add(n);
    out.push(name.trim());
  };

  // «ТЦ ...», «ТРЦ ...», «ТК ...», «ТД ...», «парк ...», «остров ...», «здание ...»
  const re = /(?:^|[\s,.])(?:ТРЦ|ТРК|ТВК|ТЦ|ТК|ТД|ТОЦ|ТОК|МФК|БЦ|парк|остров|здание|гостиница|отель|санаторий|пансионат)\s*[«"„]?\s*([А-ЯЁа-яё0-9][а-яё0-9-]*(?:\s+[А-ЯЁа-яё][а-яё0-9-]*){0,2})/giu;
  for (const m of raw.matchAll(re)) add(m[1]);

  // названия в кавычках — как менее приоритетные кандидаты
  for (const m of raw.matchAll(/[«"„]([^»"“]{3,48})[»"“]/g)) add(m[1]);

  return out;
}

/** Совпадение ориентира с POI-индексом. Возвращает {poi, score} | null */
export function matchPoi(index, candidateName) {
  const cTokens = normRu(candidateName).split(' ').filter((t) => t && !POI_STOP.has(t));
  if (!cTokens.length) return null;
  let best = null;
  let bestScore = 0;
  for (const poi of index.pois) {
    const pTokens = poi.tokens;
    let score = 0;
    let matchedAll = true;
    let strong = 0;
    for (const c of cTokens) {
      let bestTok = 0;
      for (const p of pTokens) {
        const sc = tokEq(c, p);
        if (sc > bestTok) bestTok = sc;
      }
      if (!bestTok) {
        matchedAll = false;
        break;
      }
      score += bestTok;
      if (bestTok >= 1.2 && c.length >= 4) strong++;
    }
    if (!matchedAll || strong < 1) continue;
    score -= Math.max(0, pTokens.length - cTokens.length) * 0.08;
    score += poi.weight * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = poi;
    }
  }
  if (!best || bestScore < 1.9) return null;
  return { poi: best, score: bestScore };
}

export function matchLandmark(index, address) {
  const cands = extractLandmarkCandidates(address);
  if (!cands.length) return null;
  let best = null;
  for (const c of cands) {
    const r = matchPoi(index, c);
    if (r && (!best || r.score > best.score)) best = r;
  }
  return best;
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}
