import { Link } from 'react-router-dom';
import type { Company } from '../lib/types.ts';
import { useFavorites } from '../state/favorites.tsx';
import { BoothBadge, HiringBadges, hqLabel, KelloggBadge, LogoTile, stageFunding, StarButton } from './bits.tsx';
import { Icon } from './Icon.tsx';

export function CompanyCard({ company, query }: { company: Company; query: string }) {
  const { isVisited } = useFavorites();
  const visited = isVisited(company.id);
  return (
    <article className="card-lift has-[h3_a:focus-visible]:ring-4 has-[h3_a:focus-visible]:ring-[var(--focus)] relative flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-2.5 shadow-card">
      <div className="relative">
        <LogoTile company={company} />
        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-card">
          <Icon name="pin" size={13} className="text-brand-ink" />
          {hqLabel(company)}
        </span>
        <StarButton company={company} className="absolute top-2 right-2" />
        <BoothBadge booth={company.boothNumber} className="absolute bottom-2.5 left-2.5" />
        {visited && (
          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2 py-1 text-xs font-semibold text-[var(--role-ip-ink)]">
            <Icon name="check" size={13} /> Visited
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 px-1.5 pt-3 pb-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[17px] leading-snug font-bold">
            <Link
              to={`/company/${company.id}${query ? `?${query}` : ''}`}
              className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
            >
              {company.name}
            </Link>
          </h3>
        </div>
        <p className="tabular text-sm font-semibold text-brand-ink">{stageFunding(company)}</p>
        {company.blurb && <p className="line-clamp-2 text-sm text-muted">{company.blurb}</p>}
        <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {company.kelloggAlumFounder && <KelloggBadge note={company.kelloggFounderNote} />}
          <HiringBadges roles={company.roles} compact />
        </div>
      </div>
    </article>
  );
}
