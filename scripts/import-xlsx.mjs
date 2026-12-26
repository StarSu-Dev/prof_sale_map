import ExcelJS from 'exceljs';
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATEGORY_NAMES,
  cellText,
  normalizeSpace,
  slugify,
  parseDiscount,
  extractPhones,
  extractContacts,
  parseBranches,
} from './lib/parse.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'data/profsoyuz.xlsx');
const OUT_JSON = path.join(ROOT, 'src/data/organizations.json');
const LOGO_DIR = path.join(ROOT, 'public/logos');
const DRY = process.env.GEO_DRY === '1';
const PREVIEW_OUT = path.join(ROOT, 'data/parsed-preview.json');

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(SOURCE);
await fs.mkdir(LOGO_DIR, { recursive: true });

const mediaByIndex = new Map();
for (const m of wb.model.media || []) mediaByIndex.set(m.index, m);

const usedSlugs = new Set();
function uniqueSlug(name, fallback) {
  let base = slugify(name) || fallback;
  let slug = base;
  let n = 2;
  while (usedSlugs.has(slug)) slug = `${base}-${n++}`;
  usedSlugs.add(slug);
  return slug;
}

async function extractLogo(ws, rowNumber, slug) {
  const images = ws.getImages().filter((im) => im.range.tl.nativeRow + 1 === rowNumber);
  if (!images.length) return null;
  let best = null;
  for (const im of images) {
    const media = mediaByIndex.get(im.imageId);
    if (!media?.buffer) continue;
    if (!best || media.buffer.length > best.buffer.length) best = media;
  }
  if (!best) return null;
  const ext = String(best.extension || '').toLowerCase();
  if (!['png', 'jpeg', 'jpg', 'gif', 'webp', 'bmp', 'tiff'].includes(ext)) {
    warnings.push(`Пропущен логотип ${slug}: формат ${ext || '?'}`);
    return null;
  }
  const filename = `${slug}.webp`;
  try {
    await sharp(Buffer.from(best.buffer))
      .rotate()
      .resize({ width: 360, height: 260, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84, effort: 4 })
      .toFile(path.join(LOGO_DIR, filename));
  } catch (e) {
    warnings.push(`Не удалось обработать логотип ${slug} (${best.name}.${ext}): ${e.message}`);
    return null;
  }
  return `/logos/${filename}`;
}

const organizations = [];
const categoryCounts = new Map();
const warnings = [];

for (const ws of wb.worksheets) {
  const sheetName = ws.name;
  if (sheetName === 'Общая') continue;
  const categoryId = sheetName;
  const categoryName = CATEGORY_NAMES[sheetName] || sheetName;
  if (!CATEGORY_NAMES[sheetName]) warnings.push(`Неизвестная категория (лист): ${sheetName}`);

  const headless = sheetName === 'Канцелярия';
  const startRow = headless ? 1 : 2;

  // валидация заголовков
  if (!headless) {
    const h = [1, 2, 3, 4, 5].map((c) => normalizeSpace(cellText(ws.getRow(1).getCell(c))));
    if (!/Организация/i.test(h[0])) warnings.push(`${sheetName}: неожиданный заголовок A1: «${h[0]}»`);
  }

  for (let r = startRow; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    let nameRaw;
    let discountCell;
    let addressRaw;
    let siteCell;

    if (headless) {
      nameRaw = cellText(row.getCell(1));
      discountCell = row.getCell(2);
      addressRaw = cellText(row.getCell(3));
      siteCell = row.getCell(4);
    } else {
      nameRaw = cellText(row.getCell(1));
      discountCell = row.getCell(3);
      addressRaw = cellText(row.getCell(4));
      siteCell = row.getCell(5);
    }

    const name = normalizeSpace(nameRaw).replace(/\s+/g, ' ').trim();
    if (!name) continue; // пустые строки-шаблоны

    const slug = uniqueSlug(name, `${categoryId}-${r}`);
    const discount = parseDiscount(discountCell.value, discountCell.numFmt || '');
    const addressText = normalizeSpace(addressRaw);
    const phones = extractPhones(addressText);

    const siteText = normalizeSpace(cellText(siteCell));
    const hyperlinkRaw = siteCell.hyperlink || null;
    const cleanSite = siteText.trim();
    const useHyperlink =
      hyperlinkRaw && (cleanSite === '' || /^https?:\/\//i.test(cleanSite) || /^(?:www\.)?[a-zа-яё0-9.-]+\.[a-zа-яё]{2,}\/?$/i.test(cleanSite))
        ? hyperlinkRaw
        : null;
    const contacts = extractContacts(siteText, useHyperlink);

    const branches = parseBranches(addressText, 'Ангарск');
    const logo = await extractLogo(ws, r, slug);

    const org = {
      id: slug,
      name,
      categoryId,
      category: categoryName,
      discountText: discount.text,
      discountShort: discount.short,
      discountMin: discount.min,
      discountMax: discount.max,
      addressRaw: addressText,
      phones,
      emails: contacts.emails,
      links: contacts.links,
      logo,
      branches,
      source: { sheet: sheetName, row: r },
    };
    organizations.push(org);
    categoryCounts.set(categoryName, (categoryCounts.get(categoryName) || 0) + 1);
  }
}

// Сверка с листом «Общая»
try {
  const wsAll = wb.getWorksheet('Общая');
  const allNames = new Set();
  wsAll.eachRow((row, rn) => {
    if (rn === 1) return;
    row.eachCell({ includeEmpty: false }, (cell) => {
      const t = normalizeSpace(cellText(cell)).replace(/\s+/g, ' ').trim();
      if (t) allNames.add(t);
    });
  });
  const norm = (s) => s.toLowerCase().replace(/[«»"„“”']/g, '').replace(/\s+/g, ' ').trim();
  const extractedNorm = organizations.map((o) => norm(o.name));
  const missingInSheets = [];
  for (const n of allNames) {
    const nn = norm(n);
    const prefix = nn.slice(0, 16);
    if (!extractedNorm.some((e) => e.startsWith(prefix) || prefix.startsWith(e.slice(0, 16)))) {
      missingInSheets.push(n);
    }
  }
  warnings.push(`Сверка «Общая»: перечислено ${allNames.size}, в категориях ${organizations.length}, не найдено в категориях: ${missingInSheets.length}`);
  for (const m of missingInSheets) warnings.push(`  нет на листах категорий: ${m}`);
} catch (e) {
  warnings.push(`Не удалось сверить лист «Общая»: ${e.message}`);
}

// Геокодирование
let geocodeReport = { total: 0, byPrecision: {} };
if (!DRY) {
  const { geocodeAll } = await import('./lib/geo.mjs');
  geocodeReport = await geocodeAll(organizations);
} else {
  for (const org of organizations) {
    for (const b of org.branches) {
      b.lat = null;
      b.lon = null;
      b.precision = 'none';
    }
  }
}

// сохраняем порядок категорий как в Excel
const orderedCategories = [];
for (const ws of wb.worksheets) {
  if (ws.name === 'Общая') continue;
  const name = CATEGORY_NAMES[ws.name];
  orderedCategories.push({ id: ws.name, name, count: categoryCounts.get(name) || 0 });
}

const payload = {
  generatedAt: new Date().toISOString(),
  source: 'data/profsoyuz.xlsx',
  categories: orderedCategories,
  organizations,
  geocodeReport,
};

if (DRY) {
  await fs.mkdir(path.dirname(PREVIEW_OUT), { recursive: true });
  await fs.writeFile(PREVIEW_OUT, JSON.stringify(payload, null, 2));
  console.log(`DRY: записано ${organizations.length} организаций -> ${path.relative(ROOT, PREVIEW_OUT)}`);
} else {
  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.writeFile(OUT_JSON, JSON.stringify(payload, null, 1));
  console.log(`Готово: ${organizations.length} организаций, ${orderedCategories.length} категорий -> ${path.relative(ROOT, OUT_JSON)}`);
  console.log('Геокодирование:', JSON.stringify(geocodeReport));
}

console.log('Предупреждения:');
for (const w of warnings) console.log(' -', w);
