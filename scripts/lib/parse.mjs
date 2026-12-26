export const CATEGORY_NAMES = {
  'Канцелярия': 'Канцелярия',
  'Спорт': 'Спорт',
  'Туризм': 'Туризм',
  'Хобби': 'Хобби',
  'Красота': 'Красота',
  'Для детей': 'Для детей',
  'Обучение': 'Обучение',
  'Услуги': 'Услуги',
  'Строительство и ремонт': 'Строительство и ремонт',
  'Ювелирные салоны': 'Ювелирные салоны',
  'Мебель': 'Мебель',
  'Сотовая связь': 'Сотовая связь',
  'Цветы': 'Цветы',
  'Развлечения': 'Развлечения',
  'Отдых': 'Отдых',
  'Здоровье': 'Здоровье',
  'Столовые кафе рестораны': 'Столовые, кафе, рестораны',
  'Авто': 'Авто',
  'Недвижимость': 'Недвижимость',
  'Страхование и охрана': 'Страхование и охрана',
  'Продукты': 'Продукты',
  'Дом и уют': 'Дом и уют',
  'Одежда и обувь': 'Одежда и обувь',
  'Сад огород': 'Сад и огород',
};

export function cellText(cell) {
  const v = cell?.value;
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text || '').join('');
    if (v.text != null) {
      if (typeof v.text === 'object') return cellText({ value: v.text });
      return String(v.text);
    }
    if ('result' in v) return String(v.result ?? '');
  }
  return String(v);
}

export function normalizeSpace(s) {
  return String(s ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function slugify(name) {
  return String(name)
    .toLowerCase()
    .split('')
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 52)
    .replace(/-+$/g, '');
}

/* ---------------- Discounts ---------------- */

function shortFallback(text) {
  const t = text.toLowerCase();
  if (/тариф/.test(t)) return 'Тариф';
  if (/промокод/.test(t)) return 'Промокод';
  if (/кэшбэк|кешбэк/.test(t)) return 'Кэшбэк';
  if (/бонус/.test(t)) return 'Бонус';
  if (/бесплатн/.test(t)) return 'Бонус';
  if (/спецпредложен/.test(t)) return 'Спецпредложение';
  if (/наценк/.test(t)) return 'Особые условия';
  return 'Акция';
}

export function parseDiscount(rawValue, numFmt = '') {
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    let pct = rawValue;
    if (String(numFmt).includes('%') || rawValue <= 1) pct = Math.round(rawValue * 100);
    const p = Math.max(0, Math.round(pct));
    return {
      text: `${p}%`,
      short: `${p}%`,
      min: p,
      max: p,
    };
  }

  const text = normalizeSpace(String(rawValue ?? ''))
    .replace(/\s+%/g, '%')
    .replace(/%([А-ЯЁа-яё])/gu, '% $1')
    .replace(/\n/g, ' ');
  if (!text) return { text: '', short: 'Акция', min: null, max: null };

  // "от 10% +5% по карте ..." — базовая скидка плюс бонус по карте
  if (/от\s*\d+\s*%\s*\+/.test(text)) {
    const nums = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => Number(m[1].replace(',', '.')));
    if (nums.length >= 2) {
      const min = Math.max(...nums);
      const max = nums.reduce((a, b) => a + b, 0);
      return { text, short: `${nums[0]}%+${nums[1]}%`, min, max };
    }
  }

  const range = text.match(/от\s*(\d+(?:[.,]\d+)?)\s*%?\s*до\s*(\d+(?:[.,]\d+)?)\s*%/i);
  if (range) {
    const a = Math.round(Number(range[1].replace(',', '.')));
    const b = Math.round(Number(range[2].replace(',', '.')));
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    return { text, short: `${min}–${max}%`, min, max };
  }

  const upTo = text.match(/до\s*(\d+(?:[.,]\d+)?)\s*%/i);
  if (upTo) {
    const max = Math.round(Number(upTo[1].replace(',', '.')));
    return { text, short: `до ${max}%`, min: null, max };
  }

  const from = text.match(/от\s*(\d+(?:[.,]\d+)?)\s*%/i);
  if (from) {
    const min = Math.round(Number(from[1].replace(',', '.')));
    return { text, short: `от ${min}%`, min, max: null };
  }

  const percents = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) =>
    Math.round(Number(m[1].replace(',', '.'))),
  );
  if (percents.length === 1) {
    return { text, short: `${percents[0]}%`, min: percents[0], max: percents[0] };
  }
  if (percents.length > 1) {
    const min = Math.min(...percents);
    const max = Math.max(...percents);
    return {
      text,
      short: min === max ? `${max}%` : `${min}–${max}%`,
      min,
      max,
    };
  }

  return { text, short: shortFallback(text), min: null, max: null };
}

/* ---------------- Phones / links ---------------- */

export function normalizePhone(raw, digits) {
  let d = digits;
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1);
  // городской номер с 4-значным кодом: 7 + 4 + 7 цифр
  if (d.length === 12 && d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  const valid = d.length === 11 || (d.length === 12 && d.startsWith('7'));
  return {
    raw: raw.replace(/\s+/g, ' ').replace(/[.,;:]+$/g, '').trim(),
    tel: valid ? '+' + d : null,
  };
}

export function extractPhones(text) {
  const src = String(text ?? '').replace(/\u00a0/g, ' ');
  const out = [];
  const seen = new Set();
  const re = /(?:\+?\d[\d\s\-()]{7,}\d)/g;
  for (const m of src.matchAll(re)) {
    const raw = m[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 12) continue;
    // отсекаем последовательности вида «12 34 56 78 90» без явного телефонного контекста не нужно
    const normalized = normalizePhone(raw, digits);
    const key = normalized.tel ?? digits;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
  }
  return out;
}

const URL_RE = /(?:https?:\/\/|www\.)[^\s,;]+|(?:[a-zа-яё0-9](?:[a-zа-яё0-9-]*[a-zа-яё0-9])?\.)+[a-zа-яё]{2,}(?:\/[^\s,;]*)?/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

function looksLikeUrlToken(token) {
  const t = token.toLowerCase();
  if (t.includes('@')) return false;
  if (/^(?:www\.)?(?:e-?mail|тел|phone)\./.test(t)) return false;
  if (/\.(?:ru|рф|com|net|org|biz|info|me|su|io|app|site|online|shop|store|club|gallery|pro)(?:[/:?]|$)/i.test(t)) return true;
  return /^https?:\/\//i.test(t);
}

function hostLabel(url) {
  let host = url.toLowerCase();
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    /* ignore */
  }
  if (/(?:^|\.)t\.me$|(?:^|\.)telegram\.me$/.test(host)) return 'Telegram';
  if (/(?:^|\.)vk\.com$|(?:^|\.)vk\.ru$/.test(host)) return 'ВКонтакте';
  if (/(?:^|\.)instagram\.com$/.test(host)) return 'Instagram';
  if (/(?:^|\.)ok\.ru$/.test(host)) return 'Одноклассники';
  if (/(?:^|\.)max\.ru$/.test(host)) return 'MAX';
  return 'Сайт';
}

export function extractContacts(siteTextRaw, hyperlink = null) {
  const text = normalizeSpace(String(siteTextRaw ?? '')).replace(/\n/g, ' ');
  const emails = [...new Set((text.match(EMAIL_RE) || []).map((e) => e.toLowerCase()))];
  const links = [];
  const seen = new Set();

  const labelMatch = text.match(/(сайт|телеграм|telegram|инстаграм|instagram|одноклассники|вк|vk)\s*[:\-–—]?\s*/i);

  for (const m of text.matchAll(URL_RE)) {
    if (m.index > 0 && text[m.index - 1] === '@') continue; // домен из e-mail
    let token = m[0].replace(/[).,;]+$/g, '');
    if (!looksLikeUrlToken(token)) continue;
    let url = token;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url.replace(/^www\./i, '');
    if (seen.has(url)) continue;
    seen.add(url);
    let label = hostLabel(url);
    if (links.length === 0 && labelMatch && labelMatch.index <= m.index) {
      const l = labelMatch[1].toLowerCase();
      if (l === 'сайт') label = 'Сайт';
      else if (l.includes('телеграм') || l === 'telegram') label = 'Telegram';
      else if (l.includes('инстаграм') || l === 'instagram') label = 'Instagram';
      else if (l.includes('одноклассники')) label = 'Одноклассники';
      else if (l === 'вк' || l === 'vk') label = 'ВКонтакте';
    }
    links.push({ url, label });
  }

  if (links.length === 0 && hyperlink) {
    let url = String(hyperlink).trim();
    if (/^https?:\/\//i.test(url) || /^[\wа-яё.-]+\.[a-zа-яё]{2,}/i.test(url)) {
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      links.push({ url, label: hostLabel(url) });
    }
  }

  // «Инстаграм – Crk_38» и подобные ручки без ссылки игнорируем как ссылку, но сохраняем в тексте
  return { links, emails };
}

/* ---------------- Branch splitting ---------------- */

const CITY_ALIASES = [
  ['Усолье-Сибирское', /Усолье[\s\-–—]*Сибирск(?:ое|ого|ом)?/iu],
  ['Усть-Илимск', /Усть[\s-]*Илимск(?:а|е)?/iu],
  ['Улан-Удэ', /Улан[\s-]*Удэ/iu],
  ['Усть-Ордынский', /Усть[\s-]*Ордынск(?:ий|ого)?/iu],
  ['Усть-Кут', /Усть[\s-]*Кут(?:а)?/iu],
  ['Нижнеудинск', /Нижнеудинск(?:а|е)?/iu],
  ['Новонукутский', /Новонукутск(?:ий|ого)?/iu],
  ['Белореченский', /Белореченск(?:ий|ого)?/iu],
  ['Ангарск', /Ангарск(?:а|е|у|ом)?/iu],
  ['Иркутск', /Иркутск(?:а|е|у|ом)?/iu],
  ['Шелехов', /Шелехов(?:а|е)?/iu],
  ['Черемхово', /Черемхово/iu],
  ['Свирск', /Свирск(?:а|е)?/iu],
  ['Байкальск', /Байкальск(?:а|е)?/iu],
  ['Саянск', /Саянск(?:а|е)?/iu],
  ['Братск', /Братск(?:а|е)?/iu],
  ['Зима', /(?<![\p{L}])Зим(?:а|е|ы)(?![\p{L}])/iu],
  ['Тулун', /Тулун(?:а|е)?(?![\p{L}])/iu],
  ['Тайшет', /Тайшет(?:а|е)?(?![\p{L}])/iu],
  ['Чунский', /Чунск(?:ий|ого|ом)?(?![\p{L}])/iu],
  ['Киренск', /Киренск(?:а|е)?/iu],
  ['Чита', /(?<![\p{L}])Чит(?:а|е|ы)(?![\p{L}])/iu],
  ['Сочи', /(?<![\p{L}])Сочи(?![\p{L}])/iu],
  ['Ниловка', /Ниловк(?:а|е|и)/iu],
  ['Бурдугуз', /Бурдугуз(?:а|е)?/iu],
  ['Маркова', /Марков(?:а|о)?(?![\p{L}])/iu],
  ['Хомутово', /Хомутово/iu],
  ['Иркутский район', /Иркутск(?:ий|ого)\s+район/iu],
  ['Слюдянский район', /Слюдянск(?:ий|ого)\s+район/iu],
  ['Ольхонский район', /Ольхонск(?:ий|ого)\s+район/iu],
  ['Тункинский район', /Тункинск(?:ий|ого)\s+район/iu],
];

function stripCityPrefix(text) {
  return text.replace(/^(?:г\.?\s*|город\s+|п\.?\s*|пос\.?\s*|поселок\s+|рп\.?\s*|с\.?\s*)\s*/iu, '').trim();
}

/**
 * Находит упоминания городов в строке: [{city, start, end}]
 * Упоминание засчитывается, только если перед ним начало строки, «г.», «п.» и т.п.
 * или разделитель предложения, либо это явный заголовок «Ангарск:».
 */
function findCities(segment) {
  const s = ' ' + segment + ' ';
  const found = [];
  for (const [city, re] of CITY_ALIASES) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const m of s.matchAll(g)) {
      const start = m.index - 1;
      const before = s.slice(0, m.index);
      const prevChar = before.slice(-1);
      const beforeTrim = before.trimEnd();
      const prevWord = (beforeTrim.match(/([А-ЯЁа-яёA-Za-z]+)\.?$/u) || [])[1] || '';
      const hasCityPrefix = /(?:^|\s)(?:г\.?|город|п\.?|пос\.?|поселок|рп\.?|р\.\s?п\.?|раб\.\s*пос\.?|с\.?)\s*$/iu.test(before);
      const isHeader = /^\s*$/.test(before.slice(-1)) && /:\s*$/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 3));
      const startsSegment = beforeTrim.length === 0;
      const afterSentence = /[.;:]\s*$/.test(beforeTrim) || /[«"(]\s*$/.test(beforeTrim) === false && /[.;]\s+$/.test(before);
      // не считаем «Ангарск Сити» / «Иркутская область» и прочие названия
      const tail = s.slice(m.index + m[0].length);
      const nextChar = tail[0] || '';
      if (/^\p{L}/u.test(nextChar) && !hasCityPrefix) continue;
      const afterTrim = beforeTrim.split(/\s+/).pop() || '';
      if (city === 'Иркутск' && /Иркутск(?:ая|ой|ую|ий|ого|ом)\b/u.test(m[0])) continue;
      if (city === 'Ангарск' && /Ангарск(?:ое|ой|ого|ом)\b/u.test(m[0])) continue;
      if (/^[«"']/.test(prevChar) && !hasCityPrefix) continue; // «Ангарск Сити»
      if (startsSegment || hasCityPrefix || isHeader || /[.;]\s+$/.test(before) || /^(?:Адрес|Адреса|Филиалы|Магазины|Салоны|Отделы)\b/iu.test(afterTrim)) {
        found.push({ city, start: Math.max(0, start), end: start + m[0].length });
      }
    }
  }
  found.sort((a, b) => a.start - b.start);
  // убираем пересечения
  const res = [];
  for (const f of found) {
    if (res.some((r) => f.start < r.end && f.end > r.start)) continue;
    res.push(f);
  }
  return res;
}

function preSplit(text) {
  let t = String(text ?? '')
    .replace(/\r/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*;\s*/g, '\n')
    .replace(/\s*[•●▪]\s*/g, '\n')
    .replace(/\n\s*[-–—]\s+/g, '\n')
    // «Фирменные отделы: - г. Ангарск...» — отрезаем маркер списка перед «г.»
    .replace(/([:.;])\s*[-–—]\s+(?=г\.\s*[А-ЯЁ])/gu, '$1\n');

  // «... . г. Иркутск» / «... или г. Ангарск» — разносим по строкам
  t = t.replace(/\s+(?=г\.\s*[А-ЯЁ])/gu, '\n');

  // заголовки-города «Ангарск:» / «Иркутск:»
  t = t.replace(/(^|\n)\s*(Ангарск|Иркутск|Усолье[\s\-–—]*Сибирское|Шелехов|Черемхово|Братск|Чита)\s*:/giu, '$1$2:\n');
  return t;
}

const CUT_MARKERS =
  /(?<![\p{L}])(?:телефон[а-яё]*|телефоны|тел\.|тел(?=\s)|т\.|контактн[а-яё]*|e-?mail|эл\.?\s*почт[а-яё]*|время\s+работы|режим\s+работы|график\s+работы|пн\s*[-–]\s*вс|понедельник|ежедневно|скоро\s+открытие|инст(?:аграм|аграмм)|whats?app|сайт\s*:)(?![\p{L}])/iu;

function cleanChunk(text) {
  let t = String(text ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/^(?:[-–—•]\s*)+/, '').trim();
  // отрезаем телефонные и служебные хвосты
  const cut = t.search(CUT_MARKERS);
  if (cut >= 0) t = t.slice(0, cut).trim();
  t = t.replace(EMAIL_RE, ' ');
  t = t.replace(/(?<![\p{L}])(?:Адрес|Адреса|Филиалы)\s*:\s*/giu, '');
  t = t.replace(/^[-–—\s]+/, '');
  t = t.replace(/\s*[-–—,;:]\s*$/, '');
  t = t.replace(/(?<![\p{L}])или$/iu, '').trim();
  t = t.replace(/(?:\)|,)?\s*[-–—]\s*$/, '').trim();
  // удаляем отдельно стоящие длинные номера телефонов
  t = t.replace(/(?:\+?\d[\d\s\-()]{8,}\d)/g, (m) => {
    const d = m.replace(/\D/g, '');
    return d.length >= 10 && d.length <= 12 ? ' ' : m;
  });
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
  t = t.replace(/^[,.;:\-\s]+/, '').replace(/[,;:\-\s]+$/, '').trim();
  return t;
}

function isJunkChunk(t) {
  if (!t || t.length < 4) return true;
  if (/^(?:юридический адрес|адреса и телефоны|адреса пунктов|адреса и телефоны отделов|жителям\b|скоро открытие|время работы)/iu.test(t)) return true;
  if (/^(?:фирменные магазины|фирменные отделы|сеть магазинов|магазины сети|отделы|павильон[ы]?)$/iu.test(t)) return true;
  if (/^(?:россия|иркутская область|республика бурятия)[,.\s]*$/iu.test(t)) return true;
  if (/^(?:иркутская область[,\s]*)?(?:иркутский|слюдянский|ольхонский|тункинский|шелеховский|ангарский)\s+район(?:[,\s]*(?:п\.?|пос\.?|г\.?|с\.?|рп\.?))?[,\s]*$/iu.test(t)) return true;
  return false;
}

const LOCATION_SIGNAL_RE =
  /(?:ул\.|улица|пр-кт|пр-т|пр\.|просп\.|проспект|пер\.|переулок|б-р|бульвар|шоссе|тракт|набережн|наб\.|проезд|трасса|квартал|кв-л|кв\.|микрорайон|мкр|остров|парк|пос[её]лок|район|ТЦ|ТРЦ|ТРК|ТК(?![а-яё])|ТД(?![а-яё])|МЦ(?![а-яё])|ТК\b|БЦ\b|рынок|база|массив|тер\.|территория|ЖК(?![а-яё])|ГСК|здание|ТРК|Мега|Фестиваль|Гефест|Силуэт|Шанхай|Автомир|Ермак|Универмаг|Подиум)/iu;

function hasLocationSignal(t) {
  if (LOCATION_SIGNAL_RE.test(t)) return true;
  // «Ангарск, 7-й микрорайон» уже покрыт, а «Ангарск, 12а» / «Ангарск, Карла Маркса, дом 1» / «Горького, 42» — нет
  let rest = t.trim();
  for (const [city, re] of CITY_ALIASES) {
    const m = rest.match(new RegExp('^(?:г\\.?\\s*|город\\s+|п\\.?\\s*|пос\\.?\\s*|поселок\\s+|рп\\.?\\s*|р\\.\\s?п\\.?\\s*|с\\.?\\s*)?' + re.source + '\\s*,?\\s*', 'iu'));
    if (m) {
      rest = rest.slice(m[0].length);
      break;
    }
  }
  if (/^(?:д\.?|дом|стр\.?|строение|№)?\s*\d/u.test(rest)) return true;
  if (/(?:^|,)\s*(?:дом|д\.?|стр\.?|строение)?\s*№?\s*\d/u.test(rest)) return true;
  return false;
}

const STREET_KW_SRC =
  '(?:ул\\.?|улица|пр-т|пр-кт|пр\\.|просп\\.|проспект|пер\\.?|переулок|б-р\\.?|бульвар|шоссе|тракт|наб\\.?|набережная)';
const STREET_KW_RE = new RegExp(STREET_KW_SRC + '\\s*[А-ЯЁ]', 'gu');
const STREET_SPLIT_RE = new RegExp(',\\s*(?=' + STREET_KW_SRC + '\\s*[А-ЯЁ])', 'gu');

// «г. Иркутск, ул. Рабочая, 3Б, ул. Лермонтова 343/6» — два адреса в одной строке
function splitStreetParts(piece) {
  const count = (piece.match(STREET_KW_RE) || []).length;
  if (count < 2) return [piece];
  return piece
    .split(STREET_SPLIT_RE)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Разбивает строку адреса на филиалы: [{city, address}]
 */
export function parseBranches(addressRaw, defaultCity = 'Ангарск') {
  const lines = preSplit(addressRaw).split('\n');
  const explicit = [];
  let currentCity = null;

  const push = (city, address) => {
    if (isJunkChunk(address)) return;
    explicit.push({ city, address });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^(?:юридический адрес|юр\.?\s*адрес)/iu.test(line)) continue;

    // строка-заголовок с городом
    const header = line.match(/^(Ангарск|Иркутск|Усолье[\s\-–—]*Сибирское|Шелехов|Черемхово|Братск|Чита)\s*:/iu);
    if (header) {
      const city = findCities(header[1] + ':')[0]?.city || null;
      if (city) currentCity = city;
      const rest = line.slice(header[0].length).trim();
      if (rest) push(currentCity, cleanChunk(rest));
      continue;
    }

    const mentions = findCities(line);
    if (mentions.length === 0) {
      push(currentCity, cleanChunk(line));
      continue;
    }

    for (let i = 0; i < mentions.length; i++) {
      const m = mentions[i];
      const start = m.start;
      const end = i + 1 < mentions.length ? mentions[i + 1].start : line.length;
      const piece = cleanChunk(line.slice(start, end));
      currentCity = m.city;
      for (const part of splitStreetParts(piece)) push(m.city, part);
    }
  }

  // наследуем город для кусков без города
  const firstKnown = explicit.find((b) => b.city)?.city || defaultCity;
  let lastCity = firstKnown;
  const filled = explicit.map((b) => {
    if (b.city) {
      lastCity = b.city;
      return b;
    }
    return { ...b, city: lastCity };
  });

  // убираем дубли подряд
  const seen = new Set();
  const unique = [];
  for (const b of filled) {
    const key = (b.city + '|' + b.address).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(b);
  }

  // Если у организации есть адреса с конкретной привязкой — оставляем только их,
  // иначе сохраняем один город-уровневый филиал на город.
  const concrete = unique.filter((b) => hasLocationSignal(b.address));
  if (concrete.length > 0) {
    return concrete.map((b) => ({ city: b.city, address: b.address }));
  }
  const byCity = new Map();
  for (const b of unique) {
    let city = b.city;
    if (/Иркутской области/iu.test(b.address)) city = 'Иркутск';
    if (!byCity.has(city)) byCity.set(city, { city, address: `г. ${city}`, raw: b.address });
  }
  return [...byCity.values()];
}
