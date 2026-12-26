import { BadgePercent, ChevronDown, Layers, RotateCcw, Search, SearchX, X } from 'lucide-react';
import { useMemo } from 'react';
import { getCategoryMeta } from '../lib/categories';
import { plural } from '../lib/format';
import type { Organization } from '../types';
import { OrgCard } from './OrgCard';

export type SortKey = 'discount' | 'name' | 'branches';

export interface CategoryOption {
  id: string;
  name: string;
  count: number;
}

interface SidebarProps {
  allCount: number;
  baseCount: number;
  categories: CategoryOption[];
  visible: Organization[];
  query: string;
  onQueryChange: (value: string) => void;
  categoryId: string | null;
  onCategoryChange: (id: string | null) => void;
  discountMin: number;
  onDiscountMinChange: (value: number) => void;
  sort: SortKey;
  onSortChange: (value: SortKey) => void;
  selectedOrgId: string | null;
  onSelectOrg: (id: string) => void;
  onResetFilters: () => void;
  open: boolean;
  onClose: () => void;
}

export const DISCOUNT_FILTERS = [0, 5, 10, 15, 20, 30];

export function Sidebar({
  allCount,
  baseCount,
  categories,
  visible,
  query,
  onQueryChange,
  categoryId,
  onCategoryChange,
  discountMin,
  onDiscountMinChange,
  sort,
  onSortChange,
  selectedOrgId,
  onSelectOrg,
  onResetFilters,
  open,
  onClose,
}: SidebarProps) {
  const totalCategories = useMemo(() => categories.length, [categories]);
  const hasFilters = query.trim() !== '' || categoryId !== null || discountMin > 0;

  return (
    <aside className={`sidebar${open ? ' sidebar--open' : ''}`} aria-label="Фильтры и список организаций">
      <header className="sidebar__header">
        <div className="brand">
          <span className="brand__mark">
            <BadgePercent size={22} strokeWidth={2.4} />
          </span>
          <div className="brand__text">
            <span className="brand__title">Профсоюзные скидки</span>
            <span className="brand__subtitle">
              {allCount} {plural(allCount, 'организация', 'организации', 'организаций')} · {totalCategories}{' '}
              {plural(totalCategories, 'категория', 'категории', 'категорий')}
            </span>
          </div>
        </div>
        <button type="button" className="sidebar__close" onClick={onClose} aria-label="Закрыть список">
          <X size={20} />
        </button>
      </header>

      <div className="sidebar__search">
        <Search size={18} className="search__icon" aria-hidden="true" />
        <input
          type="search"
          className="search__input"
          placeholder="Название, адрес, категория…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label="Поиск организаций"
        />
        {query && (
          <button
            type="button"
            className="search__clear"
            onClick={() => onQueryChange('')}
            aria-label="Очистить поиск"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className="sidebar__filters">
        <div className="filter-row">
          <span className="filter-row__label">Скидка</span>
          <div className="pill-group" role="group" aria-label="Минимальная скидка">
            {DISCOUNT_FILTERS.map((value) => (
              <button
                key={value}
                type="button"
                className={`pill${discountMin === value ? ' is-active' : ''}`}
                onClick={() => onDiscountMinChange(value)}
              >
                {value === 0 ? 'Любая' : `от ${value}%`}
              </button>
            ))}
          </div>
        </div>

        <div className="cat-box">
          <div className="cat-grid">
            <button
              type="button"
              className={`cat-chip cat-chip--all${categoryId === null ? ' is-active' : ''}`}
              onClick={() => onCategoryChange(null)}
            >
              <span className="cat-chip__icon">
                <Layers size={15} />
              </span>
              <span className="cat-chip__name">Все категории</span>
              <span className="cat-chip__count">{baseCount}</span>
            </button>
            {categories.map((cat) => {
              const meta = getCategoryMeta(cat.id);
              const Icon = meta.icon;
              const active = categoryId === cat.id;
              const empty = cat.count === 0 && !active;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-chip${active ? ' is-active' : ''}${empty ? ' is-empty' : ''}`}
                  style={{ ['--cat' as string]: meta.color }}
                  onClick={() => onCategoryChange(active ? null : cat.id)}
                >
                  <span className="cat-chip__icon">
                    <Icon size={15} strokeWidth={2.3} />
                  </span>
                  <span className="cat-chip__name">{cat.name}</span>
                  <span className="cat-chip__count">{cat.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="results-head">
        <span className="results-head__count">
          {visible.length} {plural(visible.length, 'предложение', 'предложения', 'предложений')}
        </span>
        <label className="sort-select">
          <span className="sr-only">Сортировка</span>
          <select value={sort} onChange={(e) => onSortChange(e.target.value as SortKey)}>
            <option value="discount">Сначала больше скидка</option>
            <option value="name">По названию</option>
            <option value="branches">Больше филиалов</option>
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
      </div>

      <div className="results-list">
        {visible.length === 0 ? (
          <div className="results-empty">
            <SearchX size={34} strokeWidth={1.6} />
            <p>Ничего не найдено</p>
            <span>Попробуйте изменить запрос или сбросить фильтры.</span>
            {hasFilters && (
              <button type="button" className="reset-btn" onClick={onResetFilters}>
                <RotateCcw size={15} />
                Сбросить фильтры
              </button>
            )}
          </div>
        ) : (
          visible.map((org) => (
            <OrgCard
              key={org.id}
              org={org}
              selected={org.id === selectedOrgId}
              onClick={() => onSelectOrg(org.id)}
            />
          ))
        )}
      </div>
    </aside>
  );
}
