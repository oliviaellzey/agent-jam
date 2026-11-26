import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon.tsx';
import { FAQ, RULES, SCHEDULE } from '../content/guide.ts';
import { FAIR } from '../lib/config.ts';
import { countdownText } from '../lib/countdown.ts';

export function Guide() {
  const { headline } = countdownText();
  return (
    <div className="mx-auto max-w-3xl">
      <section className="overflow-hidden rounded-[var(--radius-card)] bg-brand p-6 text-on-brand shadow-card sm:p-8">
        <p className="text-sm font-semibold opacity-85">{headline}</p>
        <h1 className="mt-1 text-3xl leading-tight font-extrabold sm:text-4xl">{FAIR.name} {FAIR.year}</h1>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          <Fact icon="calendar" label="Date" value={FAIR.dateLabel} />
          <Fact icon="clock" label="Time" value={FAIR.timeLabel} />
          <Fact icon="pin" label="Where" value={`${FAIR.venue}, ${FAIR.building}`} />
        </ul>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 font-semibold text-brand-ink">
            <Icon name="grid" size={18} /> Browse companies
          </Link>
          <Link to="/map" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/40 px-4 font-semibold">
            <Icon name="map" size={18} /> Open the map
          </Link>
        </div>
      </section>

      <section className="mt-6" aria-labelledby="schedule">
        <h2 id="schedule" className="text-xl font-extrabold">Schedule</h2>
        <ol className="mt-3 flex flex-col gap-2">
          {SCHEDULE.map((s) => (
            <li key={s.title} className="flex gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card">
              <span className="w-24 shrink-0 text-sm font-bold text-brand-ink">{s.time}</span>
              <div>
                <p className="font-bold">{s.title}</p>
                <p className="text-sm text-muted">{s.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-8" aria-labelledby="rules">
        <h2 id="rules" className="text-xl font-extrabold">Rules of the Road</h2>
        <p className="mt-1 text-sm text-muted">How to make the most of every booth.</p>
        <ol className="mt-3 grid gap-3 sm:grid-cols-2">
          {RULES.map((r, i) => (
            <li key={r.title} className="rounded-2xl border border-line bg-surface p-4 shadow-card">
              <p className="flex items-center gap-2 font-bold">
                <span className="tabular flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-sm text-brand-ink">{i + 1}</span>
                {r.title}
              </p>
              <p className="mt-1.5 text-sm text-muted">{r.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-8" aria-labelledby="faq">
        <h2 id="faq" className="text-xl font-extrabold">Good to know</h2>
        <dl className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface shadow-card">
          {FAQ.map((f) => (
            <div key={f.q} className="p-4">
              <dt className="font-bold">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-8 rounded-2xl bg-surface-2 p-4 text-sm text-muted">
        <p className="font-bold text-ink">Add the guide to your home screen</p>
        <p className="mt-1">iPhone: Safari → Share → Add to Home Screen. Android: Chrome menu → Install app. Then it opens like an app on fair day, even on weak wifi.</p>
      </section>
    </div>
  );
}

function Fact({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <li className="rounded-2xl bg-white/10 p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase opacity-80"><Icon name={icon} size={14} /> {label}</p>
      <p className="mt-1 font-bold">{value}</p>
    </li>
  );
}
