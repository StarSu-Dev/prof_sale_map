import { ChevronRight } from 'lucide-react';
import { getCategoryMeta } from '../lib/categories';
import { discountBadge, orgSummary } from '../lib/format';
import type { Organization } from '../types';
import { Logo } from './Logo';

interface OrgCardProps {
  org: Organization;
  selected: boolean;
  onClick: () => void;
}

export function OrgCard({ org, selected, onClick }: OrgCardProps) {
  const meta = getCategoryMeta(org.categoryId);
  const hasCoords = org.branches.some((b) => b.lat != null && b.lon != null);
  return (
    <button
      type="button"
      className={`org-card${selected ? ' is-selected' : ''}`}
      onClick={onClick}
      style={{ ['--cat' as string]: meta.color }}
    >
      <Logo org={org} />
      <span className="org-card__body">
        <span className="org-card__top">
          <span className="org-card__name">{org.name}</span>
          <span className="org-card__discount">{discountBadge(org)}</span>
        </span>
        <span className="org-card__category">{org.category}</span>
        <span className="org-card__meta">
          <span className="org-card__dot" />
          {orgSummary(org)}
          {!hasCoords && <span className="org-card__no-geo">без геометки</span>}
        </span>
      </span>
      <ChevronRight className="org-card__chevron" size={18} aria-hidden="true" />
    </button>
  );
}
