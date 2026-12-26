export type Precision = 'building' | 'quarter' | 'street' | 'landmark' | 'city' | 'none';

export interface Branch {
  city: string;
  address: string;
  lat: number | null;
  lon: number | null;
  precision?: Precision;
}

export interface OrgLink {
  url: string;
  label: string;
}

export interface Phone {
  raw: string;
  tel: string | null;
}

export interface Organization {
  id: string;
  name: string;
  categoryId: string;
  category: string;
  discountText: string;
  discountShort: string;
  discountMin: number | null;
  discountMax: number | null;
  addressRaw: string;
  phones: Phone[];
  emails: string[];
  links: OrgLink[];
  logo: string | null;
  branches: Branch[];
}

export interface CategoryInfo {
  id: string;
  name: string;
  count: number;
}

export interface Dataset {
  generatedAt: string;
  source: string;
  categories: CategoryInfo[];
  organizations: Organization[];
}
