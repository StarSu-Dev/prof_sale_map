import type { Organization, Phone } from '../types';

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function orgCities(org: Organization): string[] {
  const seen = new Set<string>();
  const cities: string[] = [];
  for (const b of org.branches) {
    if (!seen.has(b.city)) {
      seen.add(b.city);
      cities.push(b.city);
    }
  }
  return cities;
}

export function orgSummary(org: Organization): string {
  const count = org.branches.length;
  if (!count) return 'Без адреса на карте';
  const cities = orgCities(org);
  const parts: string[] = [];
  if (cities.length === 1) parts.push(cities[0]);
  else if (cities.length === 2) parts.push(cities.join(', '));
  else parts.push(`${cities[0]}, ${cities[1]} +${cities.length - 2}`);
  const branchLabel = count > 1 ? `${count} ${plural(count, 'филиал', 'филиала', 'филиалов')}` : '';
  return branchLabel ? `${parts[0]} · ${branchLabel}` : parts[0];
}

export function discountBadge(org: Organization): string {
  if (org.discountShort) return org.discountShort;
  return 'Акция';
}

export function telHref(phone: Phone): string {
  const digits = phone.tel ?? phone.raw.replace(/[^\d+]/g, '');
  return `tel:${digits}`;
}

export function cityCount(orgs: Organization[]): number {
  const set = new Set<string>();
  for (const o of orgs) for (const b of o.branches) set.add(b.city);
  return set.size;
}
