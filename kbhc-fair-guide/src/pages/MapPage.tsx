import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { HiringBadges, LogoTile, Spinner, StarButton, stageFunding } from '../components/bits.tsx';
import { Icon } from '../components/Icon.tsx';
import { activeFilterCount, boothSortValue, matches, matchesSearch, queryToFilters } from '../lib/filters.ts';
import type { Company } from '../lib/types.ts';
import { lastDirectoryQuery } from '../lib/useDirectoryQuery.ts';
import { useData } from '../state/data.tsx';
import { useFavorites } from '../state/favorites.tsx';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STAR_PATH = 'M0 -9l2.6 5.5 6 .8-4.4 4.2 1.1 6L0 13.6l-5.3 2.9 1.1-6-4.4-4.2 6-.8z';

let svgCache: Promise<string> | null = null;
function loadMapSvg() {
  svgCache ??= fetch('/map/white-auditorium.svg').then((r) => {
    if (!r.ok) throw new Error('Map file missing');
    return r.text();
  });
  return svgCache;
}

export function MapPage() {
  const { directory, byId, status } = useData();
  const { isStarred, isVisited, rows } = useFavorites();
  const [params, setParams] = useSearchParams();
  const focusBooth = params.get('booth');
  const starredOnly = params.get('starred') === '1';
  const view = params.get('view') === 'list' ? 'list' : 'map';
  const [matchOn, setMatchOn] = useState(false);
  const [selected, setSelected] = useState<string | null>(focusBooth);
  const [pulse, setPulse] = useState<string | null>(focusBooth);
  const [search, setSearch] = useState('');
  const [svg, setSvg] = useState('');
  const [svgError, setSvgError] = useState('');
  const holder = useRef<HTMLDivElement>(null);
  const zoom = useRef<ReactZoomPanPinchRef>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const outer = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<{ h: number; w: number; scale: number } | null>(null);

  useEffect(() => {
    loadMapSvg().then(setSvg, (e: Error) => setSvgError(e.message));
  }, []);

  const companyAt = useMemo(() => {
    const m = new Map<string, Company>();
    for (const b of directory?.booths ?? []) if (b.companyId && byId.get(b.companyId)) m.set(b.boothNumber, byId.get(b.companyId)!);
    for (const c of directory?.companies ?? []) if (c.boothNumber && !m.has(c.boothNumber)) m.set(c.boothNumber, c);
    return m;
  }, [directory, byId]);

  const dirFilters = useMemo(() => queryToFilters(lastDirectoryQuery()), []);
  const hasDirFilters = activeFilterCount(dirFilters) > 0 || dirFilters.q.trim() !== '';

  const suggestions = useMemo(() => {
    if (!search.trim()) return [];
    return (directory?.companies ?? []).filter((c) => c.boothNumber && matchesSearch({ ...c, description: '', blurb: '' }, search)).slice(0, 5);
  }, [search, directory]);

  const dimmed = (booth: string) => {
    const c = companyAt.get(booth);
    if (!c) return starredOnly || matchOn;
    if (starredOnly && !isStarred(c.id)) return true;
    if (matchOn && !matches(c, dirFilters)) return true;
    return false;
  };

  // Decorate the SVG: classes, labels, stars, accessibility. Runs whenever state changes.
  useLayoutEffect(() => {
    const root = holder.current?.querySelector('svg');
    if (!root) return;
    let overlay = root.querySelector<SVGGElement>('g.kbhc-overlay');
    if (!overlay) {
      overlay = document.createElementNS(SVG_NS, 'g') as SVGGElement;
      overlay.setAttribute('class', 'kbhc-overlay');
      root.appendChild(overlay);
    }
    overlay.replaceChildren();
    root.querySelectorAll<SVGGraphicsElement>('[id^="booth-"]').forEach((el) => {
      const num = el.id.slice(6);
      const c = companyAt.get(num);
      const starred = !!c && isStarred(c.id);
      const visited = !!c && isVisited(c.id);
      const dim = dimmed(num);
      const isSel = selected === num;
      el.classList.add('booth');
      el.classList.toggle('is-empty', !c);
      el.classList.toggle('is-starred', starred);
      el.classList.toggle('is-visited', visited);
      el.classList.toggle('is-dim', dim);
      el.classList.toggle('is-selected', isSel);
      el.dataset.booth = num;
      if (c) {
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', `Booth ${num}: ${c.name}${starred ? ', starred' : ''}${visited ? ', visited' : ''}`);
      } else {
        el.setAttribute('role', 'img');
        el.removeAttribute('tabindex');
        el.setAttribute('aria-label', `Booth ${num}: empty`);
      }
      const box = el.getBBox();
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', String(cx));
      label.setAttribute('y', String(cy + 7));
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('class', `booth-label${c ? '' : ' is-empty'}${dim ? ' is-dim' : ''}${isSel ? ' is-selected' : ''}${starred ? ' is-starred' : ''}`);
      label.textContent = num;
      overlay!.appendChild(label);
      if (starred) {
        const star = document.createElementNS(SVG_NS, 'path');
        star.setAttribute('d', STAR_PATH);
        star.setAttribute('transform', `translate(${box.x + box.width - 4} ${box.y + 4}) scale(0.95)`);
        star.setAttribute('class', `booth-star${dim ? ' is-dim' : ''}`);
        overlay!.appendChild(star);
      }
      if (visited) {
        const tick = document.createElementNS(SVG_NS, 'path');
        tick.setAttribute('d', `M${box.x + 6} ${box.y + box.height - 12}l4 4 8-8`);
        tick.setAttribute('class', 'booth-check');
        tick.setAttribute('style', 'fill:none;stroke:#066a47;stroke-width:3;stroke-linecap:round');
        overlay!.appendChild(tick);
      }
      if (pulse === num) {
        const ring = el.cloneNode() as SVGElement;
        ring.removeAttribute('id');
        ring.removeAttribute('role');
        ring.removeAttribute('tabindex');
        ring.removeAttribute('aria-label');
        ring.setAttribute('class', 'pulse');
        ring.setAttribute('aria-hidden', 'true');
        overlay!.appendChild(ring);
      }
    });
  });

  // Zoom to a booth, placing it in the upper part of the view so the popup card doesn't cover it.
  const zoomToBooth = (booth: string) => {
    const el = holder.current?.querySelector<SVGGraphicsElement>(`#booth-${CSS.escape(booth)}`);
    const svgEl = holder.current?.querySelector('svg');
    const api = zoom.current;
    if (!el || !svgEl || !api || !dims) return;
    const vbW = svgEl.viewBox.baseVal.width || 1000;
    const k = dims.w / vbW;
    const bb = el.getBBox();
    const scale = Math.max(2.4, dims.scale * 1.4);
    const wrapW = outer.current?.clientWidth ?? dims.w;
    const x = wrapW / 2 - (bb.x + bb.width / 2) * k * scale;
    const y = dims.h * 0.36 - (bb.y + bb.height / 2) * k * scale;
    api.setTransform(x, y, scale, 450);
  };

  // Size the map: phones get a tall map that starts zoomed to fill it; wide screens fit the whole room.
  useLayoutEffect(() => {
    if (!svg || view !== 'map') return;
    const vb = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].trim().split(/\s+/).map(Number);
    const ratio = vb && vb[2] ? vb[3] / vb[2] : 0.72;
    const measure = () => {
      const W = outer.current?.clientWidth ?? 0;
      if (!W) return;
      if (W >= 640) {
        const h = Math.min(W * ratio, window.innerHeight * 0.68);
        setDims({ h, w: h / ratio, scale: 1 });
      } else {
        const h = Math.max(340, Math.round(window.innerHeight * 0.58));
        setDims({ h, w: W, scale: Math.max(1, h / (W * ratio)) });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [svg, view]);

  // "Show on map": zoom to the booth once the map is ready.
  useEffect(() => {
    if (!svg || !focusBooth || view !== 'map') return;
    setSelected(focusBooth);
    setPulse(focusBooth);
    const t = setTimeout(() => zoomToBooth(focusBooth), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svg, focusBooth, view, dims]);

  const focusOn = (booth: string) => {
    setSelected(booth);
    setPulse(booth);
    setSearch('');
    const p = new URLSearchParams(params);
    p.delete('view');
    p.set('booth', booth);
    setParams(p, { replace: true });
    zoomToBooth(booth);
  };

  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v == null) p.delete(k);
    else p.set(k, v);
    setParams(p, { replace: true });
  };

  if (status === 'loading') return <Spinner label="Loading map" />;

  const sel = selected ? companyAt.get(selected) : undefined;
  const starredCount = [...rows.values()].filter((r) => r.starred).length;
  const boothNumbers = (directory?.booths ?? []).map((b) => b.boothNumber).sort((a, b) => boothSortValue(a) - boothSortValue(b));

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-brand-ink sm:text-sm">White Auditorium · Kellogg Global Hub</p>
          <h1 className="text-xl font-extrabold sm:text-3xl">Find every booth</h1>
        </div>
        <div role="group" aria-label="View" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
          {(['map', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setParam('view', v === 'list' ? 'list' : null)}
              className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${view === v ? 'bg-surface text-brand-ink shadow-card' : 'text-muted'}`}
            >
              <Icon name={v === 'map' ? 'map' : 'list'} size={16} /> {v === 'map' ? 'Map' : 'List'}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-[1_1_220px]">
          <label>
            <span className="sr-only">Find a company on the map</span>
            <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && suggestions[0] && focusOn(suggestions[0].boothNumber!)}
              placeholder="Find a company"
              className="h-11 w-full rounded-2xl border border-line bg-surface pr-3 pl-10 text-[16px]"
            />
          </label>
          {suggestions.length > 0 && (
            <ul className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
              {suggestions.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => focusOn(c.boothNumber!)} className="flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left hover:bg-surface-2">
                    <span className="font-semibold">{c.name}</span>
                    <span className="tabular text-sm text-muted">Booth {c.boothNumber}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Toggle on={starredOnly} onClick={() => setParam('starred', starredOnly ? null : '1')} icon="star">
          Starred only{starredCount ? ` (${starredCount})` : ''}
        </Toggle>
        <Toggle on={matchOn} onClick={() => setMatchOn((m) => !m)} icon="filter" disabled={!hasDirFilters} title={hasDirFilters ? undefined : 'Set filters on the Companies page first'}>
          Match my filters
        </Toggle>
      </div>

      {view === 'map' ? (
        <div ref={outer} className="relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-card" style={dims ? { height: dims.h } : undefined}>
          {svgError ? (
            <p className="p-10 text-center text-muted">The map couldn’t load. Try the list view.</p>
          ) : !svg || !dims ? (
            <Spinner label="Drawing the room" />
          ) : (
            <TransformWrapper key={`${dims.w}x${dims.h}`} ref={zoom} minScale={Math.min(1, dims.scale)} maxScale={7} initialScale={dims.scale} centerOnInit doubleClick={{ mode: 'zoomIn', step: 0.8 }} wheel={{ step: 0.12 }} pinch={{ step: 5 }}>
              <div className="absolute top-3 right-3 z-20 flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
                <ZoomBtn label="Zoom in" icon="plus" onClick={() => zoom.current?.zoomIn(0.6)} />
                <ZoomBtn label="Zoom out" icon="minus" onClick={() => zoom.current?.zoomOut(0.6)} />
                <ZoomBtn label="Reset view" icon="reset" onClick={() => { zoom.current?.resetTransform(); setSelected(null); setPulse(null); }} />
              </div>
              <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: dims.w, height: dims.h / dims.scale }}>
                <div
                  ref={holder}
                  className="fair-map w-full touch-none"
                  // The SVG is our own file from /public/map (no user content).
                  dangerouslySetInnerHTML={{ __html: svg }}
                  onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
                  onClick={(e) => {
                    const moved = down.current && Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 8;
                    if (moved) return;
                    const booth = (e.target as Element).closest<SVGElement>('[data-booth]')?.dataset.booth;
                    if (booth && companyAt.has(booth)) {
                      setSelected(booth);
                      setPulse(null);
                    } else setSelected(null);
                  }}
                  onKeyDown={(e) => {
                    const booth = (e.target as Element).closest<SVGElement>('[data-booth]')?.dataset.booth;
                    if (booth && companyAt.has(booth) && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setSelected(booth);
                    }
                    if (e.key === 'Escape') setSelected(null);
                  }}
                />
              </TransformComponent>
            </TransformWrapper>
          )}
          {sel && <BoothCard company={sel} booth={selected!} onClose={() => setSelected(null)} />}
        </div>
      ) : (
        <ol className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-card" aria-label="Booths in number order">
          {boothNumbers.map((b) => {
            const c = companyAt.get(b);
            return (
              <li key={b} className={`flex min-h-14 items-center gap-3 border-b border-line px-3 py-2 last:border-0 ${dimmed(b) ? 'opacity-40' : ''}`}>
                <span className="tabular flex h-10 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-soft font-extrabold text-brand-ink">{b}</span>
                {c ? (
                  <>
                    <div className="min-w-0 flex-1">
                      <Link to={`/company/${c.id}`} className="font-bold hover:underline">{c.name}</Link>
                      {isVisited(c.id) && <span className="ml-2 text-xs font-semibold text-[var(--role-ip-ink)]">✓ Visited</span>}
                      <div className="mt-1"><HiringBadges roles={c.roles} compact /></div>
                    </div>
                    <StarButton company={c} />
                  </>
                ) : (
                  <span className="text-sm text-muted">Empty</span>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
        <span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded border-2 border-brand bg-brand-soft" /> Company booth</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded border-2 border-[#b88700] bg-[#fff4cc]" /> Starred</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded border-2 border-dashed border-line" /> Empty</span>
        <span>Faded = visited. Pinch or use + / − to zoom; double-tap to zoom in.</span>
      </div>
    </div>
  );
}

function Toggle({ on, onClick, icon, children, disabled, title }: { on: boolean; onClick: () => void; icon: string; children: React.ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold disabled:opacity-40 ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface'}`}
    >
      <Icon name={on && icon === 'star' ? 'star-filled' : icon} size={16} /> {children}
    </button>
  );
}

function ZoomBtn({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="flex h-11 w-11 items-center justify-center border-b border-line last:border-0 hover:bg-surface-2">
      <Icon name={icon} size={20} />
    </button>
  );
}

function BoothCard({ company, booth, onClose }: { company: Company; booth: string; onClose: () => void }) {
  return (
    <div className="sheet-in absolute inset-x-2 bottom-2 z-30 rounded-2xl border border-line bg-surface p-3 shadow-lift sm:right-auto sm:left-3 sm:w-96" role="dialog" aria-label={`Booth ${booth}: ${company.name}`}>
      <div className="flex items-start gap-3">
        <LogoTile company={company} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="tabular text-xs font-bold text-brand-ink">Booth {booth}</p>
          <p className="truncate font-extrabold">{company.name}</p>
          <p className="truncate text-xs text-muted">{stageFunding(company)}</p>
        </div>
        <StarButton company={company} />
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-9 items-center justify-center rounded-full text-muted">
          <Icon name="x" size={18} />
        </button>
      </div>
      <div className="mt-2 flex items-end gap-2">
        <div className="min-w-0 flex-1"><HiringBadges roles={company.roles} compact /></div>
        <Link to={`/company/${company.id}`} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-brand px-3.5 text-sm font-semibold text-on-brand">
          View profile <Icon name="chevronRight" size={16} />
        </Link>
      </div>
    </div>
  );
}
