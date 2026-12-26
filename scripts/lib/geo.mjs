// Геокодирование филиалов по локальному OSM-индексу (data/geo/*.json).
// Индекс собирается скриптом scripts/build-geo-index.mjs.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normRu,
  houseVariants,
  extractQuarter,
  extractHouse,
  extractStreetCandidates,
  matchBestStreet,
  matchLandmark,
  haversineKm,
} from './geoutil.mjs';
import { CITIES } from '../build-geo-index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GEO_DIR = path.join(ROOT, 'data/geo');
const OVERRIDES_PATH = path.join(ROOT, 'data/geo-overrides.json');

const FALLBACK_CENTERS = {
  'Сочи': [43.5855, 39.7231],
  'Иркутский район': [52.2891, 104.2798],
  'Слюдянский район': [51.5193, 104.141],
  'Ольхонский район': [52.7996, 106.4046],
};
const DEFAULT_CENTER = [52.5443, 103.8882];

const aliasToSlug = new Map();
for (const c of CITIES) for (const a of c.aliases) aliasToSlug.set(a, c.slug);

function prepareIndex(raw, slug) {
  const streets = raw.streets.map(([key, type, display, lat, lon, count]) => ({
    key,
    type,
    display,
    lat,
    lon,
    count,
    tokens: key.split(' ').filter(Boolean),
  }));
  const streetsByKey = new Map(streets.map((s) => [s.key, s]));
  const pois = raw.pois.map(([name, lat, lon, weight]) => ({
    name,
    lat,
    lon,
    weight,
    tokens: normRu(name).split(' ').filter(Boolean),
  }));
  return { slug, ...raw, streets, streetsByKey, pois };
}

export async function loadContext() {
  const indexes = new Map();
  for (const c of CITIES) {
    try {
      const raw = JSON.parse(await fs.readFile(path.join(GEO_DIR, `${c.slug}.json`), 'utf8'));
      indexes.set(c.slug, prepareIndex(raw, c.slug));
    } catch {
      /* индекса города нет — будет fallback на центр */
    }
  }
  let overrides = [];
  try {
    overrides = JSON.parse(await fs.readFile(OVERRIDES_PATH, 'utf8'));
  } catch {
    /* нет файла ручных координат */
  }
  return { indexes, overrides };
}

function findOverride(overrides, orgId, address, city) {
  for (const o of overrides) {
    if (o.orgId !== orgId) continue;
    if (o.city && o.city !== city) continue;
    if (o.match && !address.toLowerCase().includes(o.match.toLowerCase())) continue;
    return o;
  }
  return null;
}

function coordDist2(a, b) {
  const dlat = a[0] - b[0];
  const dlon = (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180);
  return dlat * dlat + dlon * dlon;
}

function pickCoord(entry, near) {
  if (typeof entry[0] === 'number') return entry;
  if (!near) return entry[0];
  return [...entry].sort((a, b) => coordDist2(a, near) - coordDist2(b, near))[0];
}

function lookupHouse(index, key, house, near) {
  const table = index.houses[key];
  if (!table) return null;
  for (const v of houseVariants(house)) {
    const entry = table[v];
    if (entry) return pickCoord(entry, near);
  }
  return null;
}

function placeCoord(index, key, kind) {
  const looseRest = key.replace(/^(?:мкр|кв|name):/, '');
  const isNamed = key.startsWith('мкр:') && /[а-я]/.test(looseRest);
  const areaCoord = (areaKey) => {
    const a = index.areas[areaKey];
    return a ? [a[0], a[1]] : null;
  };
  if (isNamed) {
    if (index.places[key]) return index.places[key];
    const words = looseRest.split(' ').filter(Boolean);
    const names = new Set([
      looseRest,
      `${looseRest} микрорайон`,
      `микрорайон ${looseRest}`,
      `${[...words].reverse().join(' ')} микрорайон`,
    ]);
    for (const n of names) {
      if (index.placeNames[n]) return index.placeNames[n];
      const ac = areaCoord(`name:${n}`);
      if (ac) return ac;
    }
    return areaCoord(key);
  }
  if (index.places[key]) return index.places[key];
  const ac = areaCoord(key);
  if (ac) return ac;
  if (kind === 'micro' && index.placeNames[looseRest]) return index.placeNames[looseRest];
  if (kind === 'micro') {
    const ac2 = areaCoord(`name:${looseRest}`);
    if (ac2) return ac2;
  }
  return null;
}

export function geocodeBranch(org, branch, ctx) {
  const addr = branch.address;
  const ov = findOverride(ctx.overrides, org.id, addr, branch.city);
  if (ov) return { lat: ov.lat, lon: ov.lon, precision: ov.precision || 'landmark' };

  const slug = aliasToSlug.get(branch.city);
  const index = slug ? ctx.indexes.get(slug) : null;
  const cityCenter = index?.center || FALLBACK_CENTERS[branch.city] || DEFAULT_CENTER;
  if (!index) return { lat: cityCenter[0], lon: cityCenter[1], precision: 'city' };

  const cityNames = [index.city, ...(index.aliases || [])];
  const q = extractQuarter(addr);
  const { house } = extractHouse(addr);
  const cands = extractStreetCandidates(addr, cityNames);
  const streetMatch = matchBestStreet(index, cands);

  if (q) {
    let qc = placeCoord(index, q.key, q.kind);
    if (!qc && q.altKey) qc = placeCoord(index, q.altKey, q.kind);
    if (qc) {
      const hn = house || q.houseAlt || q.altHouse || (streetMatch ? streetMatch.inlineHouse : null);
      if (hn) {
        const h = lookupHouse(index, q.key, hn, qc);
        if (h) return { lat: h[0], lon: h[1], precision: 'building' };
        if (streetMatch) {
          const h2 = lookupHouse(index, streetMatch.street.key, hn, qc);
          if (h2 && haversineKm(h2[0], h2[1], qc[0], qc[1]) < 3.5) {
            return { lat: h2[0], lon: h2[1], precision: 'building' };
          }
        }
      }
      return { lat: qc[0], lon: qc[1], precision: 'quarter' };
    }
  }

  if (streetMatch) {
    const st = streetMatch.street;
    const hn = house || streetMatch.inlineHouse || q?.houseAlt || null;
    if (hn) {
      const h = lookupHouse(index, st.key, hn, cityCenter);
      if (h) return { lat: h[0], lon: h[1], precision: 'building' };
    }
    return { lat: st.lat, lon: st.lon, precision: 'street' };
  }

  if (house) {
    // адреса вида «Белореченский, дом 36» — дом привязан к населённому пункту
    const h = lookupHouse(index, `name:${normRu(index.city)}`, house, cityCenter);
    if (h) return { lat: h[0], lon: h[1], precision: 'building' };
  }

  const lm = matchLandmark(index, addr) || matchLandmark(index, org.name);
  if (lm) return { lat: lm.poi.lat, lon: lm.poi.lon, precision: 'landmark' };

  return { lat: cityCenter[0], lon: cityCenter[1], precision: 'city' };
}

export async function geocodeAll(organizations) {
  const ctx = await loadContext();
  const byPrecision = { building: 0, quarter: 0, street: 0, landmark: 0, city: 0 };
  const unresolved = [];

  for (const org of organizations) {
    const seen = new Map();
    const kept = [];
    for (const branch of org.branches) {
      const res = geocodeBranch(org, branch, ctx);
      const lat = Math.round(res.lat * 1e6) / 1e6;
      const lon = Math.round(res.lon * 1e6) / 1e6;
      const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
      if (seen.has(key)) continue;
      seen.set(key, branch);
      branch.lat = lat;
      branch.lon = lon;
      branch.precision = res.precision;
      kept.push(branch);
      byPrecision[res.precision] = (byPrecision[res.precision] || 0) + 1;
      if (res.precision === 'city') {
        unresolved.push(`[${branch.city}] ${org.name} :: ${branch.address}`);
      }
    }
    org.branches = kept;
  }

  const total = Object.values(byPrecision).reduce((a, b) => a + b, 0);
  return { total, byPrecision, unresolved, indexesLoaded: ctx.indexes.size };
}
