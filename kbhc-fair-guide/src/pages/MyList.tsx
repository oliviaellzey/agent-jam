import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiringBadges, LogoTile } from '../components/bits.tsx';
import { Icon, LinkedInIcon } from '../components/Icon.tsx';
import { boothSortValue } from '../lib/filters.ts';
import { exportText } from '../lib/exportList.ts';
import type { Company } from '../lib/types.ts';
import { useAuth } from '../state/auth.tsx';
import { useData } from '../state/data.tsx';
import { useFavorites } from '../state/favorites.tsx';
import { useToast } from '../state/toast.tsx';

type Sort = 'booth' | 'starred' | 'name';
const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;

export function MyList() {
  const { byId } = useData();
  const { rows, isVisited, toggleVisited, toggleStar } = useFavorites();
  const { session } = useAuth();
  const toast = useToast();
  const [sort, setSort] = useState<Sort>('booth');

  const items = useMemo(() => {
    const list = [...rows.values()].filter((r) => r.starred && byId.has(r.companyId)).map((r) => ({ row: r, company: byId.get(r.companyId)! }));
    if (sort === 'booth') list.sort((a, b) => boothSortValue(a.company.boothNumber) - boothSortValue(b.company.boothNumber) || a.company.name.localeCompare(b.company.name));
    if (sort === 'starred') list.sort((a, b) => (b.row.starredAt ?? '').localeCompare(a.row.starredAt ?? ''));
    if (sort === 'name') list.sort((a, b) => a.company.name.localeCompare(b.company.name));
    return list;
  }, [rows, byId, sort]);

  const companies: Company[] = items.map((i) => i.company);
  const visitedCount = items.filter((i) => i.row.visited).length;
  const text = exportText(companies, (id) => isVisited(id));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied your list');
    } catch {
      toast('Couldn’t copy. Try Print or Email instead.');
    }
  };
  const mailto = `mailto:${encodeURIComponent(session?.email ?? '')}?subject=${encodeURIComponent('My KBHC Startup & Growth Fair list')}&body=${encodeURIComponent(text)}`;

  if (!items.length)
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="text-5xl" aria-hidden>⭐</p>
        <h1 className="mt-4 text-2xl font-extrabold">My List</h1>
        <p className="mt-2 text-muted">Nothing starred yet. Browse companies and tap the star on the ones you want to meet.</p>
        <Link to="/" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-brand px-6 font-semibold text-on-brand">
          <Icon name="grid" size={18} /> Browse companies
        </Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="print-only mb-4">
        <h1 className="text-xl font-bold">My KBHC Startup &amp; Growth Fair list</h1>
      </div>
      <div className="no-print mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-brand-ink">Your walking order</p>
          <h1 className="text-2xl font-extrabold sm:text-3xl">My List</h1>
        </div>
        <Link to="/map?starred=1" className="flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-on-brand">
          <Icon name="map" size={18} /> View on map
        </Link>
      </div>

      <div className="no-print mb-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card">
        <div className="flex items-center justify-between text-sm font-semibold">
          <span className="tabular">{visitedCount} of {items.length} visited</span>
          {visitedCount === items.length && <span className="text-[var(--role-ip-ink)]">All done. Amazing! 🎉</span>}
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={visitedCount} aria-label="Visited progress">
          <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(visitedCount / items.length) * 100}%` }} />
        </div>
      </div>

      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        <label className="flex h-11 items-center gap-2 rounded-2xl border border-line bg-surface px-3">
          <span className="text-sm text-muted">Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-full bg-transparent text-sm font-semibold" aria-label="Sort My List">
            <option value="booth">Booth number</option>
            <option value="starred">Date starred</option>
            <option value="name">Name</option>
          </select>
        </label>
        <div className="ml-auto flex flex-wrap gap-2">
          <ActionBtn icon="copy" onClick={() => void copy()}>Copy</ActionBtn>
          <ActionBtn icon="print" onClick={() => window.print()}>Print</ActionBtn>
          <a href={mailto} className="flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold">
            <Icon name="mail" size={16} /> Email to me
          </a>
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {items.map(({ company: c, row }) => (
          <li key={c.id} className={`rounded-[var(--radius-card)] border border-line bg-surface p-3 shadow-card ${row.visited ? 'opacity-75' : ''}`}>
            <div className="flex items-center gap-3">
              <span className="tabular flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-brand text-on-brand">
                <span className="text-[10px] font-semibold uppercase opacity-80">Booth</span>
                <span className="text-lg leading-none font-extrabold">{c.boothNumber ?? '–'}</span>
              </span>
              <LogoTile company={c} size="sm" />
              <div className="min-w-0 flex-1">
                <Link to={`/company/${c.id}`} className="block truncate font-extrabold hover:underline">{c.name}</Link>
                <p className="truncate text-xs text-muted">{c.hqCity}, {c.hqState}</p>
              </div>
              <button type="button" onClick={() => toggleStar(c.id, c.name)} aria-label={`Remove ${c.name} from My List`} className="no-print flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line text-[#c58f00]">
                <Icon name="star-filled" size={20} />
              </button>
            </div>
            <div className="mt-2.5"><HiringBadges roles={c.roles} compact /></div>
            <div className="mt-2 flex items-center gap-2 border-t border-line pt-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl pr-2 text-sm font-semibold">
                <input type="checkbox" checked={row.visited} onChange={() => toggleVisited(c.id)} className="h-5 w-5 accent-[var(--brand)]" />
                <span>{row.visited ? 'Visited ✓' : 'Mark visited'}</span>
              </label>
              <span className="ml-auto flex gap-1.5">
                {c.websiteUrl && (
                  <a href={c.websiteUrl} {...ext} aria-label={`${c.name} website (opens in a new tab)`} className="flex h-11 w-11 items-center justify-center rounded-full border border-line"><Icon name="globe" size={17} /></a>
                )}
                {c.linkedinCompanyUrl && (
                  <a href={c.linkedinCompanyUrl} {...ext} aria-label={`${c.name} on LinkedIn (opens in a new tab)`} className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-[#0a66c2]"><LinkedInIcon size={16} /></a>
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-sm text-muted">Coffee chats are booked after the fair through CMC. Keep this list handy for follow-ups.</p>
    </div>
  );
}

function ActionBtn({ icon, onClick, children }: { icon: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold">
      <Icon name={icon} size={16} /> {children}
    </button>
  );
}
