import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { FAIR } from '../lib/config.ts';
import { countdownText } from '../lib/countdown.ts';
import { useAuth } from '../state/auth.tsx';
import { useData } from '../state/data.tsx';
import { useFavorites } from '../state/favorites.tsx';
import { Icon } from './Icon.tsx';

const NAV = [
  { to: '/', label: 'Companies', icon: 'grid', end: true },
  { to: '/map', label: 'Map', icon: 'map', end: false },
  { to: '/my-list', label: 'My List', icon: 'star', end: false },
  { to: '/guide', label: 'Fair guide', icon: 'info', end: false },
];

export function CountdownBanner() {
  const { headline, sub } = countdownText();
  return (
    <div className="no-print bg-banner text-on-banner">
      <div className="mx-auto flex max-w-[1600px] items-center justify-center gap-2 px-4 py-2 text-center text-[13px] sm:text-sm">
        <Icon name="sparkles" size={16} className="text-gold" />
        <p>
          <strong className="font-bold">{headline}</strong> <span className="opacity-85">{sub}</span>
        </p>
      </div>
    </div>
  );
}

function AccountMenu() {
  const { session, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const initial = (session?.email[0] ?? '?').toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft font-bold text-brand-ink"
      >
        {initial}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-lift">
          <p className="truncate px-3 py-2 text-sm text-muted">Signed in as<br /><span className="font-semibold text-ink">{session?.email}</span></p>
          <button role="menuitem" type="button" onClick={() => void signOut()} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left font-semibold hover:bg-surface-2">
            <Icon name="logout" size={18} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { starredIds } = useFavorites();
  const { directory, offline } = useData();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const count = starredIds.filter((id) => directory?.companies.some((c) => c.id === id) ?? true).length;

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[80] focus:m-2 focus:rounded-lg focus:bg-surface focus:p-3">
        Skip to content
      </a>
      <CountdownBanner />
      <header className="no-print sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4">
          <Link to="/" className="flex min-w-0 items-center gap-2.5" aria-label="KBHC Fair Guide home">
            <img src="/icons/icon.svg" alt="" width={36} height={36} className="rounded-[10px]" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-extrabold">KBHC Fair Guide</span>
              <span className="block truncate text-xs text-muted">Startup &amp; Growth Fair {FAIR.year}</span>
            </span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${isActive ? 'bg-brand-soft text-brand-ink' : 'text-muted hover:text-ink'}`
                }
              >
                <Icon name={n.icon} size={18} />
                {n.label}
                {n.to === '/my-list' && count > 0 && <span className="tabular rounded-full bg-brand px-2 py-0.5 text-xs text-on-brand">{count}</span>}
              </NavLink>
            ))}
          </nav>
          <Link
            to="/my-list"
            className="relative ml-auto flex h-11 w-11 items-center justify-center rounded-full text-[#c58f00] md:hidden"
            aria-label={`My List, ${count} starred`}
          >
            <Icon name={count ? 'star-filled' : 'star'} size={24} />
            {count > 0 && (
              <span className="tabular absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-brand px-1.5 text-center text-[11px] leading-5 font-bold text-on-brand">
                {count}
              </span>
            )}
          </Link>
          <AccountMenu />
        </div>
      </header>
      {offline && (
        <p className="no-print bg-[var(--role-su-bg)] px-4 py-2 text-center text-sm font-medium text-[var(--role-su-ink)]">
          You’re offline. Showing the copy saved on this device.
        </p>
      )}
      <main id="main" className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-5 pb-28 md:pb-12">
        {children}
      </main>
      <Footer />
      <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${isActive ? 'text-brand-ink' : 'text-muted'}`}
            >
              {({ isActive }) => (
                <>
                  <span className={`flex h-7 w-12 items-center justify-center rounded-full ${isActive ? 'bg-brand-soft' : ''}`}>
                    <Icon name={n.icon} size={20} />
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

function Footer() {
  const { directory } = useData();
  const updated = directory?.updatedAt
    ? new Date(directory.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null;
  return (
    <footer className="no-print border-t border-line pb-24 md:pb-0">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-1 px-4 py-6 text-xs text-muted sm:flex-row sm:justify-between">
        <p>{updated ? `Directory updated ${updated}` : 'Directory'} · Kellogg Business of Healthcare Club</p>
        <p>This site stores only your email, your stars and visited marks. Your list is private to you.</p>
      </div>
    </footer>
  );
}
