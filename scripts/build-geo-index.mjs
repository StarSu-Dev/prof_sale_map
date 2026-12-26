// Сборка локального гео-индекса из OpenStreetMap через Overpass API.
// Результат кэшируется в data/geo/<slug>.json и используется скриптом импорта
// (scripts/lib/geo.mjs) для офлайн-геокодирования адресов.
//
// Запуск: node scripts/build-geo-index.mjs [--force] [--only angarsk,irkutsk]

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  baseNorm,
  normRu,
  normHouse,
  streetNameTokens,
  streetKey,
  STREET_TYPE_WORDS,
  placeKeyFromName,
} from './lib/geoutil.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GEO_DIR = path.join(ROOT, 'data/geo');
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const UA = 'prof-sale-map-dev/1.0';

export const CITIES = [
  { slug: 'angarsk', city: 'Ангарск', aliases: ['Ангарск'], bbox: [52.45, 103.78, 52.62, 104.0], center: [52.5443, 103.8882] },
  { slug: 'irkutsk', city: 'Иркутск', aliases: ['Иркутск'], bbox: [52.2, 104.15, 52.4, 104.48], center: [52.2891, 104.2798] },
  { slug: 'usolye', city: 'Усолье-Сибирское', aliases: ['Усолье-Сибирское'], bbox: [52.68, 103.55, 52.8, 103.74], center: [52.7575, 103.6407] },
  { slug: 'shelekhov', city: 'Шелехов', aliases: ['Шелехов'], bbox: [52.15, 103.98, 52.24, 104.15], center: [52.2097, 104.0977] },
  { slug: 'cheremkhovo', city: 'Черемхово', aliases: ['Черемхово'], bbox: [53.08, 103.0, 53.2, 103.18], center: [53.1373, 103.0895] },
  { slug: 'svirsk', city: 'Свирск', aliases: ['Свирск'], bbox: [53.03, 103.28, 53.13, 103.4], center: [53.0663, 103.3423] },
  { slug: 'baykalsk', city: 'Байкальск', aliases: ['Байкальск'], bbox: [51.47, 103.97, 51.57, 104.23], center: [51.5193, 104.141] },
  { slug: 'sayansk', city: 'Саянск', aliases: ['Саянск'], bbox: [54.06, 102.06, 54.17, 102.3], center: [54.1123, 102.1785] },
  { slug: 'bratsk', city: 'Братск', aliases: ['Братск'], bbox: [56.02, 101.4, 56.4, 102.05], center: [56.1517, 101.6335] },
  { slug: 'ustilimsk', city: 'Усть-Илимск', aliases: ['Усть-Илимск'], bbox: [57.88, 102.64, 58.02, 102.88], center: [57.9595, 102.7342] },
  { slug: 'ustkut', city: 'Усть-Кут', aliases: ['Усть-Кут'], bbox: [56.74, 105.68, 56.84, 105.84], center: [56.781, 105.746] },
  { slug: 'ustorda', city: 'Усть-Ордынский', aliases: ['Усть-Ордынский'], bbox: [52.78, 104.72, 52.84, 104.8], center: [52.8052, 104.7535] },
  { slug: 'khomutovo', city: 'Хомутово', aliases: ['Хомутово'], bbox: [52.44, 104.33, 52.52, 104.43], center: [52.4742, 104.3793] },
  { slug: 'zima', city: 'Зима', aliases: ['Зима'], bbox: [53.84, 101.96, 53.96, 102.14], center: [53.9211, 102.0492] },
  { slug: 'tulun', city: 'Тулун', aliases: ['Тулун'], bbox: [54.53, 100.52, 54.62, 100.64], center: [54.5621, 100.5792] },
  { slug: 'nizhneudinsk', city: 'Нижнеудинск', aliases: ['Нижнеудинск'], bbox: [54.87, 98.97, 54.94, 99.09], center: [54.9025, 99.029] },
  { slug: 'taishet', city: 'Тайшет', aliases: ['Тайшет'], bbox: [55.9, 97.95, 55.97, 98.06], center: [55.9385, 98.0197] },
  { slug: 'kirensk', city: 'Киренск', aliases: ['Киренск'], bbox: [57.74, 108.06, 57.82, 108.16], center: [57.7764, 108.1163] },
  { slug: 'chunsky', city: 'Чунский', aliases: ['Чунский'], bbox: [56.05, 99.58, 56.13, 99.7], center: [56.0912, 99.6337] },
  { slug: 'novonukutsky', city: 'Новонукутский', aliases: ['Новонукутский'], bbox: [53.67, 102.68, 53.73, 102.75], center: [53.7002, 102.7115] },
  { slug: 'markova', city: 'Маркова', aliases: ['Маркова'], bbox: [52.19, 104.16, 52.25, 104.28], center: [52.2132, 104.2054] },
  { slug: 'belorechensky', city: 'Белореченский', aliases: ['Белореченский'], bbox: [52.79, 103.49, 52.84, 103.57], center: [52.8138, 103.5265] },
  { slug: 'burduguz', city: 'Бурдугуз', aliases: ['Бурдугуз'], bbox: [52.03, 104.57, 52.08, 104.64], center: [52.0517, 104.603] },
  { slug: 'nilovka', city: 'Ниловка', aliases: ['Ниловка'], bbox: [51.66, 101.64, 51.72, 101.72], center: [51.6917, 101.6793] },
  { slug: 'chita', city: 'Чита', aliases: ['Чита'], bbox: [51.98, 113.35, 52.12, 113.6], center: [52.034, 113.4994] },
  { slug: 'ulanude', city: 'Улан-Удэ', aliases: ['Улан-Удэ'], bbox: [51.75, 107.5, 51.9, 107.7], center: [51.8335, 107.5841] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round6 = (v) => Math.round(v * 1e6) / 1e6;

let endpointCursor = 0;

async function overpass(query, attempt = 1) {
  let lastErr = null;
  for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
    const url = OVERPASS_ENDPOINTS[endpointCursor];
    endpointCursor = (endpointCursor + 1) % OVERPASS_ENDPOINTS.length;
    const host = url.replace(/^https:\/\//, '').split('/')[0];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'User-Agent': UA,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(180_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 120).replace(/\s+/g, ' ')}`);
      }
      const json = await res.json();
      return json.elements || [];
    } catch (e) {
      lastErr = e;
      console.warn(`  ! Overpass (${host}): ${e.message}`);
    }
  }
  if (attempt >= 5) throw lastErr;
  const wait = 6000 * attempt;
  console.warn(`  ! все зеркала Overpass недоступны, повтор через ${wait / 1000}с`);
  await sleep(wait);
  return overpass(query, attempt + 1);
}

function coordOf(e) {
  const lat = e.lat ?? e.center?.lat;
  const lon = e.lon ?? e.center?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  return [lat, lon];
}

function detectStreetType(raw) {
  const words = baseNorm(raw).split(/\s+/);
  if (words.length > 1 && STREET_TYPE_WORDS.has(words[0])) return words[0];
  if (words.length > 1 && STREET_TYPE_WORDS.has(words[words.length - 1])) return words[words.length - 1];
  return '';
}

function poiWeight(tags) {
  const name = tags.name || '';
  const shop = tags.shop || '';
  const t = tags.tourism || '';
  const l = tags.leisure || '';
  const a = tags.amenity || '';
  if (shop === 'mall' || shop === 'department_store') return 3;
  if (/^(?:ТЦ|ТРЦ|ТРК|ТВК|ТД|ТОЦ|ТОК|МФК|БЦ)(?:\b|\s)/i.test(name)) return 3;
  if (a === 'marketplace' || t === 'resort' || l === 'park' || l === 'water_park' || l === 'stadium') return 2;
  if (t) return 2;
  return 1;
}

async function buildCity(cfg) {
  const [s, w, n, e] = cfg.bbox;
  const bbox = `${s},${w},${n},${e}`;
  const t0 = Date.now();
  console.log(`[${cfg.slug}] ${cfg.city}: запрос адресов и place-объектов...`);
  const q1 = `[out:json][timeout:180];\n(\n  nwr["addr:housenumber"](${bbox});\n  nwr["place"](${bbox});\n);\nout center;`;
  const addrEls = await overpass(q1);
  console.log(`[${cfg.slug}] адреса+place: ${addrEls.length} элементов (${((Date.now() - t0) / 1000).toFixed(1)}с)`);

  await sleep(2500);
  console.log(`[${cfg.slug}] запрос POI...`);
  const q2 = `[out:json][timeout:180];\n(\n  nwr["shop"](${bbox});\n  nwr["tourism"](${bbox});\n  nwr["leisure"~"^(park|garden|stadium|sports_centre|fitness_centre|amusement_arcade|water_park|ice_rink|bowling_alley|playground)$"](${bbox});\n  nwr["amenity"~"^(marketplace|cinema|theatre|restaurant|cafe|fast_food|bank|fuel|pharmacy|hospital|clinic|dentist|veterinary|kindergarten|school|college|university|community_centre|events_venue|conference_centre|bus_station|parking)$"](${bbox});\n);\nout center;`;
  const poiEls = await overpass(q2);
  console.log(`[${cfg.slug}] POI: ${poiEls.length} элементов (${((Date.now() - t0) / 1000).toFixed(1)}с)`);

  const places = {};
  const placeNames = {};
  const areas = {}; // key -> {lat, lon, count}
  const streetsAgg = new Map(); // key -> {key, type, display, lat, lon, count}
  const houses = {}; // key -> {house -> [lat,lon] | [[lat,lon], ...]}

  const addHouse = (key, house, c) => {
    let table = houses[key];
    if (!table) {
      table = {};
      houses[key] = table;
    }
    const cur = table[house];
    const p = [round6(c[0]), round6(c[1])];
    if (!cur) table[house] = p;
    else if (typeof cur[0] === 'number') {
      if (Math.abs(cur[0] - p[0]) > 1e-5 || Math.abs(cur[1] - p[1]) > 1e-5) table[house] = [cur, p];
    } else {
      if (!cur.some((x) => Math.abs(x[0] - p[0]) < 1e-5 && Math.abs(x[1] - p[1]) < 1e-5)) cur.push(p);
    }
  };
  const addArea = (key, c) => {
    const a = areas[key] || { lat: 0, lon: 0, count: 0 };
    a.lat += c[0];
    a.lon += c[1];
    a.count += 1;
    areas[key] = a;
  };

  let houseCount = 0;
  for (const el of addrEls) {
    const tags = el.tags || {};
    const c = coordOf(el);
    if (!c) continue;

    if (tags.place && tags.name) {
      const pk = placeKeyFromName(tags.name);
      if (pk && !places[pk.key]) places[pk.key] = [round6(c[0]), round6(c[1])];
      const loose = normRu(tags.name);
      if (loose && !placeNames[loose]) placeNames[loose] = [round6(c[0]), round6(c[1])];
    }

    if (!tags['addr:housenumber']) continue;
    const house = normHouse(tags['addr:housenumber']);
    if (!house) continue;
    houseCount++;

    const streetRaw = tags['addr:street'];
    const placeRaw = tags['addr:place'];
    const suburbRaw = tags['addr:suburb'];

    let primary = null;
    if (streetRaw) {
      const tokens = streetNameTokens(streetRaw);
      if (tokens.length) {
        const key = streetKey(tokens);
        primary = key;
        addHouse(key, house, c);
        let st = streetsAgg.get(key);
        if (!st) {
          st = { key, tokens, type: detectStreetType(streetRaw), display: streetRaw, lat: 0, lon: 0, count: 0 };
          streetsAgg.set(key, st);
        }
        st.lat += c[0];
        st.lon += c[1];
        st.count += 1;
      }
    }

    const extraRaw = placeRaw || (!streetRaw ? suburbRaw : null);
    const extraKey = extraRaw ? placeKeyFromName(extraRaw)?.key || `name:${normRu(extraRaw)}` : null;
    if (extraKey) {
      if (!streetRaw || extraKey !== primary) addHouse(extraKey, house, c);
      addArea(extraKey, c);
    }
    // дома на улицах внутри микрорайона тоже полезны для поиска по кварталу+дому
    if (streetRaw && (placeRaw || suburbRaw)) {
      const subRaw = placeRaw || suburbRaw;
      const sk = placeKeyFromName(subRaw)?.key || `name:${normRu(subRaw)}`;
      if (sk !== primary && sk !== extraKey) addHouse(sk, house, c);
    }
  }

  // POI
  const poisMap = new Map();
  const addPoi = (name, c, weight) => {
    if (!name) return;
    const clean = String(name).trim();
    if (clean.length < 3 || clean.length > 60) return;
    if (/^(?:автобус|маршрут|остановка|автобусная|троллейбус|трамвай)/i.test(clean)) return;
    const tokens = normRu(clean).split(' ').filter(Boolean);
    if (!tokens.length || tokens.length > 8) return;
    const key = tokens.join(' ');
    const prev = poisMap.get(key);
    if (!prev || prev[3] < weight) poisMap.set(key, [clean, round6(c[0]), round6(c[1]), weight]);
  };
  for (const el of poiEls) {
    const tags = el.tags || {};
    const c = coordOf(el);
    if (!c || !tags.name) continue;
    if (el.type === 'relation' && tags.type === 'route') continue;
    addPoi(tags.name, c, poiWeight(tags));
  }
  // place-объекты (острова, парки, посёлки) тоже как ориентиры
  for (const el of addrEls) {
    const tags = el.tags || {};
    const c = coordOf(el);
    if (!c || !tags.name || !tags.place) continue;
    if (['city', 'town', 'village', 'hamlet'].includes(tags.place)) continue;
    addPoi(tags.name, c, tags.place === 'island' ? 2 : 1);
  }

  const center = [...cfg.center];
  const cityPlace = addrEls.find(
    (el) => el.tags?.name === cfg.city && ['city', 'town', 'village'].includes(el.tags?.place) && coordOf(el),
  );
  if (cityPlace) {
    const c = coordOf(cityPlace);
    // берём первый попавшийся place-центр, если он рядом с ожидаемым центром (чтобы не попасть на тёзку)
    if (Math.abs(c[0] - center[0]) < 0.3 && Math.abs(c[1] - center[1]) < 0.4) {
      center[0] = round6(c[0]);
      center[1] = round6(c[1]);
    }
  }

  const areasOut = {};
  for (const [k, a] of Object.entries(areas)) {
    areasOut[k] = [round6(a.lat / a.count), round6(a.lon / a.count), a.count];
  }
  const streetsOut = [...streetsAgg.values()].map((st) => [
    st.key,
    st.type,
    st.display,
    round6(st.lat / st.count),
    round6(st.lon / st.count),
    st.count,
  ]);
  streetsOut.sort((a, b) => b[5] - a[5]);

  const index = {
    slug: cfg.slug,
    city: cfg.city,
    aliases: cfg.aliases,
    bbox: cfg.bbox,
    center,
    places,
    placeNames,
    areas: areasOut,
    streets: streetsOut,
    houses,
    pois: [...poisMap.values()],
  };

  await fs.mkdir(GEO_DIR, { recursive: true });
  const outPath = path.join(GEO_DIR, `${cfg.slug}.json`);
  await fs.writeFile(outPath, JSON.stringify(index));
  const stat = await fs.stat(outPath);
  console.log(
    `[${cfg.slug}] готово: домов ${houseCount}, улиц ${streetsOut.length}, place ${Object.keys(places).length}, POI ${poisMap.size}, ` +
      `размер ${(stat.size / 1024 / 1024).toFixed(2)} МБ, ${((Date.now() - t0) / 1000).toFixed(1)}с`,
  );
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const onlyArg = args.find((a) => a.startsWith('--only'));
  const only = onlyArg
    ? (onlyArg.includes('=') ? onlyArg.split('=')[1] : args[args.indexOf(onlyArg) + 1])?.split(',').map((s) => s.trim())
    : null;

  const list = only ? CITIES.filter((c) => only.includes(c.slug)) : CITIES;
  for (const cfg of list) {
    const outPath = path.join(GEO_DIR, `${cfg.slug}.json`);
    if (!force) {
      try {
        await fs.access(outPath);
        console.log(`[${cfg.slug}] кэш есть, пропускаю (--force для пересборки)`);
        continue;
      } catch {
        /* нет кэша */
      }
    }
    try {
      await buildCity(cfg);
    } catch (e) {
      console.error(`[${cfg.slug}] ОШИБКА: ${e.message}`);
    }
    await sleep(2500);
  }
  console.log('Готово.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
