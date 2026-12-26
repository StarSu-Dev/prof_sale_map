import { useState } from 'react';
import { getCategoryMeta } from '../lib/categories';
import type { Organization } from '../types';

interface LogoProps {
  org: Organization;
  size?: 'sm' | 'lg';
}

export function Logo({ org, size = 'sm' }: LogoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const meta = getCategoryMeta(org.categoryId);
  const Icon = meta.icon;
  const showImage = Boolean(org.logo) && failedSrc !== org.logo;

  if (showImage) {
    return (
      <div className={`logo logo--${size} logo--image`}>
        <img
          src={org.logo ? `${import.meta.env.BASE_URL}${org.logo.replace(/^\//, '')}` : ''}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailedSrc(org.logo)}
        />
      </div>
    );
  }

  return (
    <div
      className={`logo logo--${size} logo--fallback`}
      style={{ ['--cat' as string]: meta.color }}
      aria-hidden="true"
    >
      <Icon size={size === 'lg' ? 40 : 20} strokeWidth={2} />
    </div>
  );
}
