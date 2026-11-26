import { useState, type ReactNode } from 'react';
import { FOCUS_TINTS, ROLES, type Role } from '../lib/config.ts';
import type { Company } from '../lib/types.ts';
import { useFavorites } from '../state/favorites.tsx';
import { Icon } from './Icon.tsx';

export function tintFor(c: Pick<Company, 'focusAreas'>) {
  return `tint-${FOCUS_TINTS[c.focusAreas[0]] ?? 'default'}`;
}

function initials(name: string) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

/** Big, friendly logo tile on a pastel background tinted by focus area. */
export function LogoTile({ company, size = 'card' }: { company: Company; size?: 'card' | 'hero' | 'sm' }) {
  const [failed, setFailed] = useState(false);
  const box = size === 'card' ? 'aspect-[2/1] w-full sm:aspect-[16/10]' : size === 'hero' ? 'h-24 w-24 sm:h-28 sm:w-28' : 'h-12 w-12';
  const text = size === 'card' ? 'text-4xl' : size === 'hero' ? 'text-3xl' : 'text-base';
  return (
    <div className={`${box} ${tintFor(company)} flex items-center justify-center overflow-hidden rounded-[var(--radius-tile)]`}>
      {company.logoUrl && !failed ? (
        <img
          src={company.logoUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={size === 'card' ? 'max-h-[55%] max-w-[65%] object-contain' : 'max-h-[75%] max-w-[75%] object-contain'}
        />
      ) : (
        <span aria-hidden className={`${text} font-extrabold tracking-tight text-ink/70`}>
          {initials(company.name)}
        </span>
      )}
    </div>
  );
}

export function RoleBadge({ role, compact = false }: { role: Role; compact?: boolean }) {
  const r = ROLES.find((x) => x.id === role)!;
  return (
    <span className={`role-${role} inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap`}>
      <Icon name={r.icon} size={14} />
      {compact ? r.short : r.label}
    </span>
  );
}

export function HiringBadges({ roles, compact = false }: { roles: Role[]; compact?: boolean }) {
  if (!roles.length)
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line px-2.5 py-1 text-xs font-medium text-muted">
        Roles not yet listed
      </span>
    );
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Hiring">
      {roles.map((r) => (
        <li key={r}>
          <RoleBadge role={r} compact={compact} />
        </li>
      ))}
    </ul>
  );
}

export function Pill({ icon, children, className = '' }: { icon?: string; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-sm font-medium text-ink ${className}`}>
      {icon && <Icon name={icon} size={15} className="text-muted" />}
      {children}
    </span>
  );
}

export function KelloggBadge({ note }: { note?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-on-brand" title={note || undefined}>
      <Icon name="graduation" size={14} /> Kellogg alum founder
    </span>
  );
}

export function StarButton({ company, size = 'md', className = '' }: { company: Company; size?: 'md' | 'lg'; className?: string }) {
  const { isStarred, toggleStar } = useFavorites();
  const [pop, setPop] = useState(false);
  const on = isStarred(company.id);
  const dim = size === 'lg' ? 'h-12 w-12' : 'h-11 w-11';
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${company.name} from My List` : `Star ${company.name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setPop(true);
        toggleStar(company.id, company.name);
      }}
      onAnimationEnd={() => setPop(false)}
      className={`${dim} z-10 inline-flex items-center justify-center rounded-full border bg-surface shadow-card transition-colors ${
        on ? 'border-gold/60 text-[#c58f00]' : 'border-line text-muted hover:text-ink'
      } ${className}`}
    >
      <Icon name={on ? 'star-filled' : 'star'} size={size === 'lg' ? 26 : 22} className={pop ? 'star-pop' : ''} />
    </button>
  );
}

export function BoothBadge({ booth, className = '' }: { booth: string | null; className?: string }) {
  if (!booth) return <span className={`text-xs font-medium text-muted ${className}`}>Booth TBA</span>;
  return (
    <span className={`tabular inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-on-brand ${className}`}>
      <Icon name="pin" size={13} /> Booth {booth}
    </span>
  );
}

export function stageFunding(c: Company) {
  return [c.stageRaw || c.stageGroup, c.fundingDisplay].filter(Boolean).join(' · ');
}

export function hqLabel(c: Company) {
  return [c.hqCity, c.hqState].filter(Boolean).join(', ');
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-soft border-t-brand" />
      <span className="text-sm">{label}…</span>
    </div>
  );
}
