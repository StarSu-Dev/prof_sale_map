import { BadgePercent, ExternalLink, Globe, Mail, MapPin, Phone, X } from 'lucide-react';
import { getCategoryMeta, PRECISION_LABEL } from '../lib/categories';
import { telHref } from '../lib/format';
import type { Organization } from '../types';
import { Logo } from './Logo';

interface OrgDetailsProps {
  org: Organization;
  activeBranch: number | null;
  onSelectBranch: (index: number | null) => void;
  onClose: () => void;
}

export function OrgDetails({ org, activeBranch, onSelectBranch, onClose }: OrgDetailsProps) {
  const meta = getCategoryMeta(org.categoryId);
  const Icon = meta.icon;
  const geoBranches = org.branches
    .map((b, index) => ({ b, index }))
    .filter(({ b }) => b.lat != null && b.lon != null);
  const hasContacts = org.phones.length > 0 || org.links.length > 0 || org.emails.length > 0;

  return (
    <aside className="details" style={{ ['--cat' as string]: meta.color }} aria-label={org.name}>
      <button type="button" className="details__close" onClick={onClose} aria-label="Закрыть">
        <X size={20} />
      </button>

      <div className="details__scroll">
        <div className="details__hero">
          <Logo org={org} size="lg" />
          <span className="details__category">
            <Icon size={14} strokeWidth={2.4} />
            {org.category}
          </span>
        </div>

        <h2 className="details__name">{org.name}</h2>

        <div className="details__discount">
          <span className="details__discount-icon">
            <BadgePercent size={22} />
          </span>
          <div className="details__discount-body">
            <span className="details__discount-label">Скидка по профсоюзной карте</span>
            <span className="details__discount-text">{org.discountText}</span>
          </div>
        </div>

        <section className="details__section">
          <div className="details__section-head">
            <h3>
              Адреса{org.branches.length > 0 ? <span className="details__count">{org.branches.length}</span> : null}
            </h3>
            {geoBranches.length > 1 && (
              <button type="button" className="details__link-btn" onClick={() => onSelectBranch(null)}>
                Показать все на карте
              </button>
            )}
          </div>

          {org.branches.length === 0 ? (
            <div className="details__empty">
              <MapPin size={18} />
              <span>Адрес не указан. Уточняйте условия и место оказания услуги по контактам ниже.</span>
            </div>
          ) : (
            <ul className="branch-list">
              {org.branches.map((branch, index) => {
                const clickable = branch.lat != null && branch.lon != null;
                const precision = branch.precision ?? 'none';
                return (
                  <li key={`${branch.address}-${index}`}>
                    <button
                      type="button"
                      className={`branch${activeBranch === index ? ' is-active' : ''}${clickable ? '' : ' is-disabled'}`}
                      disabled={!clickable}
                      onClick={() => onSelectBranch(index)}
                    >
                      <MapPin size={17} className="branch__icon" />
                      <span className="branch__text">
                        <span className="branch__address">{branch.address}</span>
                        {clickable && precision !== 'building' && (
                          <span className="branch__precision">
                            Координаты: {PRECISION_LABEL[precision] ?? 'приблизительно'}
                          </span>
                        )}
                        {!clickable && <span className="branch__precision">Нет координат для карты</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {hasContacts && (
          <section className="details__section">
            <div className="details__section-head">
              <h3>Контакты</h3>
            </div>
            <div className="contact-list">
              {org.phones.map((phone, index) => (
                <a key={`${phone.raw}-${index}`} className="contact" href={telHref(phone)}>
                  <Phone size={16} />
                  <span>{phone.raw}</span>
                </a>
              ))}
              {org.links.map((link) => (
                <a key={link.url} className="contact" href={link.url} target="_blank" rel="noreferrer">
                  <Globe size={16} />
                  <span>{link.label}</span>
                  <span className="contact__url">{link.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                  <ExternalLink size={13} className="contact__ext" />
                </a>
              ))}
              {org.emails.map((email) => (
                <a key={email} className="contact" href={`mailto:${email}`}>
                  <Mail size={16} />
                  <span>{email}</span>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
