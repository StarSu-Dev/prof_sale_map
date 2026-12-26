import { List } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { MapView } from './components/MapView';
import type { FocusRequest } from './components/MapView';
import { OrgDetails } from './components/OrgDetails';
import { Sidebar } from './components/Sidebar';
import type { CategoryOption, SortKey } from './components/Sidebar';
import { dataset } from './data/dataset';
import type { Organization } from './types';

const ALL_ORGS = dataset.organizations;

const SORTERS: Record<SortKey, (a: Organization, b: Organization) => number> = {
  discount: (a, b) =>
    (b.discountMax ?? -1) - (a.discountMax ?? -1) ||
    (b.discountMin ?? -1) - (a.discountMin ?? -1) ||
    a.name.localeCompare(b.name, 'ru'),
  name: (a, b) => a.name.localeCompare(b.name, 'ru'),
  branches: (a, b) =>
    b.branches.length - a.branches.length ||
    (b.discountMax ?? -1) - (a.discountMax ?? -1) ||
    a.name.localeCompare(b.name, 'ru'),
};

function matchesQuery(org: Organization, tokens: string[]): boolean {
  if (!tokens.length) return true;
  const haystack = [
    org.name,
    org.category,
    org.discountText,
    org.addressRaw,
    org.phones.map((p) => `${p.raw} ${p.tel ?? ''}`).join(' '),
    ...org.branches.map((b) => `${b.city} ${b.address}`),
  ]
    .join('\n')
    .toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export function App() {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [discountMin, setDiscountMin] = useState(0);
  const [sort, setSort] = useState<SortKey>('discount');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<number | null>(null);
  const [focus, setFocus] = useState<FocusRequest>({ token: 0, orgId: null, branch: null });
  const [listOpen, setListOpen] = useState(false);

  const orgById = useMemo(() => new Map(ALL_ORGS.map((o) => [o.id, o])), []);

  const base = useMemo(() => {
    const tokens = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return ALL_ORGS.filter((org) => {
      if (discountMin > 0 && (org.discountMax ?? -1) < discountMin) return false;
      return matchesQuery(org, tokens);
    });
  }, [deferredQuery, discountMin]);

  const categories = useMemo<CategoryOption[]>(() => {
    const counts = new Map<string, number>();
    for (const org of base) counts.set(org.categoryId, (counts.get(org.categoryId) ?? 0) + 1);
    return dataset.categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      count: counts.get(cat.id) ?? 0,
    }));
  }, [base]);

  const visible = useMemo(() => {
    const filtered = categoryId ? base.filter((o) => o.categoryId === categoryId) : base;
    return [...filtered].sort(SORTERS[sort]);
  }, [base, categoryId, sort]);

  const selectedOrg = selectedOrgId ? (orgById.get(selectedOrgId) ?? null) : null;

  useEffect(() => {
    if (selectedOrgId && !visible.some((o) => o.id === selectedOrgId)) {
      setSelectedOrgId(null);
      setSelectedBranch(null);
    }
  }, [visible, selectedOrgId]);

  const selectFromList = useCallback((id: string) => {
    setSelectedOrgId(id);
    setSelectedBranch(null);
    setFocus((f) => ({ token: f.token + 1, orgId: id, branch: null }));
    setListOpen(false);
  }, []);

  const selectFromMap = useCallback((orgId: string, branchIndex: number) => {
    setSelectedOrgId(orgId);
    setSelectedBranch(branchIndex);
  }, []);

  const selectBranch = useCallback(
    (index: number | null) => {
      if (!selectedOrgId) return;
      setSelectedBranch(index);
      setFocus((f) => ({ token: f.token + 1, orgId: selectedOrgId, branch: index }));
    },
    [selectedOrgId],
  );

  const closeDetails = useCallback(() => {
    setSelectedOrgId(null);
    setSelectedBranch(null);
  }, []);

  const resetFilters = useCallback(() => {
    setQuery('');
    setCategoryId(null);
    setDiscountMin(0);
  }, []);

  return (
    <div className="app">
      <Sidebar
        allCount={ALL_ORGS.length}
        baseCount={base.length}
        categories={categories}
        visible={visible}
        query={query}
        onQueryChange={setQuery}
        categoryId={categoryId}
        onCategoryChange={setCategoryId}
        discountMin={discountMin}
        onDiscountMinChange={setDiscountMin}
        sort={sort}
        onSortChange={setSort}
        selectedOrgId={selectedOrgId}
        onSelectOrg={selectFromList}
        onResetFilters={resetFilters}
        open={listOpen}
        onClose={() => setListOpen(false)}
      />

      <main className="stage">
        <MapView
          orgs={visible}
          selectedOrgId={selectedOrgId}
          selectedBranch={selectedBranch}
          focus={focus}
          onSelectOrg={selectFromMap}
        />

        {!listOpen && (
          <button type="button" className="list-toggle" onClick={() => setListOpen(true)}>
            <List size={18} />
            Список
            <span className="list-toggle__count">{visible.length}</span>
          </button>
        )}

        {selectedOrg && (
          <OrgDetails
            org={selectedOrg}
            activeBranch={selectedBranch}
            onSelectBranch={selectBranch}
            onClose={closeDetails}
          />
        )}
      </main>
    </div>
  );
}
