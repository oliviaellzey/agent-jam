import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BoothBadge, HiringBadges, hqLabel, KelloggBadge, LogoTile, Pill, Spinner, StarButton } from '../components/bits.tsx';
import { Icon, LinkedInIcon } from '../components/Icon.tsx';
import { STAGE_LABELS } from '../lib/config.ts';
import { applyFilters, filtersToQuery, EMPTY_FILTERS } from '../lib/filters.ts';
import { useDirectoryQuery } from '../lib/useDirectoryQuery.ts';
import { useData } from '../state/data.tsx';
import { useFavorites } from '../state/favorites.tsx';

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

export function CompanyPage() {
  const { id = '' } = useParams();
  const { directory, byId, status } = useData();
  const { filters, query } = useDirectoryQuery();
  const { isVisited, toggleVisited } = useFavorites();
  const company = byId.get(id);

  const list = useMemo(() => applyFilters(directory?.companies ?? [], filters), [directory, filters]);
  const idx = list.findIndex((c) => c.id === id);
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const qs = query ? `?${query}` : '';

  if (status === 'loading') return <Spinner />;
  if (!company)
    return (
      <div className="py-20 text-center">
        <p className="text-lg font-bold">We couldn’t find that company.</p>
        <p className="mt-1 text-sm text-muted">It may not be attending this year.</p>
        <Link to="/" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand px-5 font-semibold text-on-brand">Browse all companies</Link>
      </div>
    );

  const visited = isVisited(company.id);
  const stageLabel = company.stageRaw && company.stageRaw !== company.stageGroup ? company.stageRaw : STAGE_LABELS[company.stageGroup];

  return (
    <article className="mx-auto max-w-3xl">
      <nav className="mb-4 flex items-center justify-between gap-2" aria-label="Company navigation">
        <Link to={`/${qs}`} className="flex min-h-11 items-center gap-1 rounded-full pr-3 text-sm font-semibold text-brand-ink">
          <Icon name="chevronLeft" size={18} /> All companies
        </Link>
        {idx >= 0 && (
          <div className="flex items-center gap-1">
            <span className="tabular mr-1 text-xs text-muted">{idx + 1} of {list.length}</span>
            <NavArrow to={prev && `/company/${prev.id}${qs}`} label={prev ? `Previous: ${prev.name}` : 'No previous company'} icon="chevronLeft" />
            <NavArrow to={next && `/company/${next.id}${qs}`} label={next ? `Next: ${next.name}` : 'No next company'} icon="chevronRight" />
          </div>
        )}
      </nav>

      <header className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card sm:p-6">
        <div className="flex items-start gap-4">
          <LogoTile company={company} size="hero" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl leading-tight font-extrabold sm:text-3xl">{company.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <BoothBadge booth={company.boothNumber} className="!px-3 !py-1.5 !text-sm" />
              {company.kelloggAlumFounder && <KelloggBadge note={company.kelloggFounderNote} />}
            </div>
          </div>
          <StarButton company={company} size="lg" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {company.boothNumber ? (
            <Link to={`/map?booth=${encodeURIComponent(company.boothNumber)}`} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-on-brand">
              <Icon name="map" size={18} /> Show on map
            </Link>
          ) : (
            <span className="flex min-h-12 items-center justify-center rounded-2xl bg-surface-2 text-sm text-muted">Booth not assigned yet</span>
          )}
          <button
            type="button"
            aria-pressed={visited}
            onClick={() => toggleVisited(company.id)}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border font-semibold ${visited ? 'border-transparent role-iq_paid' : 'border-line'}`}
          >
            <Icon name="check" size={18} /> {visited ? 'Visited' : 'Mark visited'}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Quick facts">
          <Pill icon="pin">{hqLabel(company)}</Pill>
          {company.yearFounded && <Pill icon="calendar">Founded {company.yearFounded}</Pill>}
          <Pill icon="sparkles">{stageLabel}</Pill>
          {company.fundingDisplay && <Pill icon="coin">{company.fundingDisplay}{company.fundingUsdM != null ? ' raised' : ''}</Pill>}
        </div>
        <div className="mt-4">
          <h2 className="mb-1.5 text-xs font-bold tracking-wide text-muted uppercase">Hiring</h2>
          <HiringBadges roles={company.roles} />
        </div>
      </header>

      {(company.blurb || company.description || company.focusAreas.length > 0) && (
        <section className="mt-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card sm:p-6" aria-labelledby="about">
          <h2 id="about" className="text-lg font-extrabold">About</h2>
          {company.blurb && <p className="mt-2 text-[17px] font-semibold text-ink">{company.blurb}</p>}
          {company.description && <p className="mt-2 leading-relaxed text-muted">{company.description}</p>}
          {company.focusAreas.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Focus areas">
              {company.focusAreas.map((t) => (
                <li key={t}>
                  <Link
                    to={`/?${filtersToQuery({ ...EMPTY_FILTERS, focus: [t] })}`}
                    className="inline-flex min-h-9 items-center rounded-full border border-line px-3.5 text-sm font-semibold text-brand-ink hover:border-brand"
                  >
                    {t}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {company.reps.length > 0 && (
        <section className="mt-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card sm:p-6" aria-labelledby="meet">
          <h2 id="meet" className="text-lg font-extrabold">Who you’ll meet</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {company.reps.map((r) => (
              <li key={r.name} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
                <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft font-bold text-brand-ink">
                  {r.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{r.name}</p>
                  {r.title && <p className="text-sm text-muted">{r.title}</p>}
                  {r.pastRoles && <p className="mt-0.5 text-xs text-muted">Previously: {r.pastRoles}</p>}
                </div>
                {r.linkedinUrl && (
                  <a href={r.linkedinUrl} {...ext} className="flex min-h-11 items-center gap-1.5 rounded-full bg-[#0a66c2] px-3.5 text-sm font-semibold text-white" aria-label={`${r.name} on LinkedIn (opens in a new tab)`}>
                    <LinkedInIcon size={16} /> LinkedIn
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(company.websiteUrl || company.linkedinCompanyUrl) && (
        <section className="mt-4 flex flex-wrap gap-2" aria-label="Links">
          {company.websiteUrl && (
            <a href={company.websiteUrl} {...ext} className="flex min-h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-4 font-semibold shadow-card">
              <Icon name="globe" size={18} /> {company.name} website <Icon name="external" size={15} className="text-muted" />
            </a>
          )}
          {company.linkedinCompanyUrl && (
            <a href={company.linkedinCompanyUrl} {...ext} className="flex min-h-12 items-center gap-2 rounded-2xl bg-[#0a66c2] px-4 font-semibold text-white shadow-card">
              <LinkedInIcon /> {company.name} on LinkedIn <Icon name="external" size={15} />
            </a>
          )}
        </section>
      )}
    </article>
  );
}

function NavArrow({ to, label, icon }: { to: string | null; label: string; icon: string }) {
  const cls = 'flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface';
  return to ? (
    <Link to={to} aria-label={label} title={label} className={`${cls} hover:border-brand`}>
      <Icon name={icon} size={20} />
    </Link>
  ) : (
    <span aria-hidden className={`${cls} opacity-35`}>
      <Icon name={icon} size={20} />
    </span>
  );
}
