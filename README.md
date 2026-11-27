# Pulse Fitness Tracker

A phone-first fitness tracker website: log a workout in under a minute, see weekly trends that tell you what to do next, and keep every number yours. Sporty dark design (with a light mode), a weekly points scoreboard, and four tabs: **Today · Train · Fuel · Recover**.

## What it does

| Tab | What's there |
|---|---|
| **Today** | Weekly points scoreboard (workouts, minutes, and daily water, protein, sleep and steps goals), Start workout / Repeat last / Log cardio, this week's workouts vs target, volume, average effort (RPE), minutes and steps (daily average, days at goal) with change vs the same point last week, weight 7-day average with a sparkline, last night's sleep, latest personal records, today's water/protein/sleep goals, weekly streak. **Week recap** shows any week vs the one before plus suggestions for next week. |
| **Train** | **Log workout**: start empty, from a template, or repeat your last session; add exercises by search; each exercise shows last session's sets with **Copy last**; big number inputs with optional RPE; the draft autosaves. **Log cardio** (run, bike, walk, swim, other). **History** with date and exercise filters. **Exercise progress**: per exercise, charts of estimated 1-rep max, best set and weekly volume, plus a PR table. **Templates**, and **Strava** sync. |
| **Fuel** | Hydration in ounces (+8/+16 oz) and daily goals for calories, protein, carbs, fat and fiber, each with a progress bar. **📷 Snap a meal**: add a photo and/or a description and AI estimates the nutrition, which you can adjust before saving. Meals can also be added by hand, with one-tap "add again". |
| **Recover** | **Sleep & recovery**: sleep, optional resting heart rate and HRV, a 1–5 "how I feel" score, with trend charts (raw values; no made-up readiness score). **Weight** with a 7-day moving average. Charts have 4-week, 12-week and 1-year views. |
| **Settings** (ME button) | Main goal, workouts per week, units (lb/kg, mi/km), target weight, daily goals, dark/light theme, exercise library (add, rename, archive), install instructions, export and import, sample data, delete all. |

Estimated 1-rep max uses the Epley formula, weight × (1 + reps ÷ 30), and only for sets of 12 reps or fewer. A personal record is the heaviest weight for a rep count, or the highest estimated 1-rep max, beaten on a later day than the previous best.

## Your data

- Everything you log is stored **on your device**, in the browser's database (IndexedDB). Nothing goes to a server, and there are no analytics or trackers.
- **Back up:** Settings → **Export backup (JSON)** saves everything in one file. **Export CSV** gives readable spreadsheets: sets, cardio, body, recovery, meals (with macros), water, exercises, templates.
- **AI meal estimates** are the one exception to "nothing leaves your device": when you tap **Estimate**, that meal's photo and description are sent to Anthropic's API to make the estimate. Photos are shrunk on your phone first and aren't stored by Pulse.
- **Restore or move devices:** Settings → **Import backup (JSON)** replaces the data on this device with the file. Every row is checked first, so a bad file changes nothing.
- **iPhone note:** the home-screen app keeps its own copy of your data, separate from Safari. Export in one and import in the other to move data across. Installing to the home screen also stops Safari from clearing the data after weeks without a visit.
- Pulse v1 data on the same device moves over automatically on first open. The old copy is kept in the browser under `pulse.v1.backup`.

## Run it locally

Requires Node.js 22 or newer. There's nothing to install for the site itself.

```bash
npm start
```

Then open http://localhost:8080. Strava shows as "not set up" locally.

## Tests

```bash
npm test
```

This runs the unit tests for the calculations, data layer, points, insights, export and Strava function.

```bash
npm run e2e
```

This runs the browser tests for every main flow, including logging a 5-exercise repeat workout in 4 taps, dashboard load time with 2 years of data, export → import round trip, offline loading, and an accessibility check (labels and WCAG AA contrast on every screen in both themes). They use Playwright with Chromium; if Playwright isn't installed, install it once with `npx playwright install chromium`.

## Put it online

The site is plain files in `site/` plus two small server-side files, one for Strava and one for AI meal estimates. Their single dependency is Anthropic's SDK, which the host installs automatically.

### Cloudflare Pages (recommended, free)

1. Sign up at https://dash.cloudflare.com (the free plan is fine).
2. Go to **Workers & Pages → Create → Pages → Connect to Git**, allow access to your GitHub account, and pick this repository.
3. Build settings: **Framework preset** None, **Build command** empty, **Build output directory** `site`. Click **Save and Deploy**.
4. You get an address like `https://your-project.pages.dev`. Every push to `main` publishes automatically.
5. Under the project's **Settings → Variables and Secrets**, add your keys as **Secret** (encrypted) values, then publish again from **Deployments → Retry deployment**:
   - `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `SESSION_SECRET` (Strava)
   - `ANTHROPIC_API_KEY` (AI meal estimates)
   - `SITE_PASSWORD` (optional, but recommended: a `.pages.dev` site is public, so this keeps strangers and your API credit safe. You type it once per device.)

The functions live in `functions/` (Cloudflare's format) and reuse the code in `netlify/functions/`; the optional password gate is `functions/_middleware.js`.

### Netlify (alternative)

Connect the repository in Netlify (**Add new project → Import an existing project → GitHub**). `netlify.toml` sets everything; there's no build command. Netlify's free plan charges credits per publish, so batch your changes.

### Moving hosts

Your logs live in your browser and are tied to the site's address. Before switching, open the old site and go to **ME → Export backup**, then on the new site go to **ME → Import backup**. Also update Strava's callback domain and the link in your Apple Health Shortcut.

### Connect Strava

Strava's API requires a Strava subscription.

1. Create an API application at https://www.strava.com/settings/api. Set **Website** to your site's address, and **Authorization Callback Domain** to the domain only (e.g. `your-project.pages.dev`).
2. In your host's settings (Cloudflare: **Settings → Variables and Secrets**), add `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` and `SESSION_SECRET` (any long random text). Then publish again.
3. On the site, tap **Connect** and approve on Strava. Your last year of activities imports, and new ones sync when you open Pulse (at most every 30 minutes). Activities matching a workout you logged yourself on the same day are linked, not duplicated, and your edits are kept on future syncs.

To get Apple Watch workouts in, let the Strava iPhone app read workouts from Apple Health.

### Sync steps, resting heart rate and HRV from Apple Health

A Shortcut you build once in Apple's Shortcuts app reads today's steps, your latest resting heart rate and your latest HRV from Apple Health. It then opens Pulse with them in the link, for example `/#health?steps=8432&rhr=55&hrv=48.2`, and Pulse saves them for today: steps show on Today and count toward the weekly points, and heart data goes to Recover. Running it again just updates today's numbers, and each sync can be undone. The numbers travel in the link on your phone, with no server involved.

Step-by-step instructions, with a copy button for your link, are in the site: **Recover → Apple Health → Set up**, or **ME → Apple Health**. Set the Shortcut to run every evening from the Shortcuts **Automation** tab. Steps have a daily goal (default 10,000, changeable in Settings); each day you hit it earns 20 points. Steps can also be entered by hand from the Steps row on Today. Sleep is still logged by hand, because adding up Apple's sleep stages reliably in Shortcuts is error-prone.

### Turn on AI meal estimates

1. Create an API key at https://platform.claude.com (**API keys → Create key**) and add a payment method. API use is billed by Anthropic separately from any Claude subscription.
2. In your host's settings, add `ANTHROPIC_API_KEY` with that key, then publish again.
3. In Pulse, go to **Fuel → 📷 Snap a meal**, add a photo and/or a description, and tap **Estimate nutrition**.

Estimates use Claude Opus 5.5 at low effort through Anthropic's official SDK, with automatic fallback to another model if a request is declined. A typical meal costs about one to two US cents. You can set a monthly spending limit in the Anthropic Console. Anyone who can open your site can use the button, so set `SITE_PASSWORD` while the key is set.

### Install on your phone

Open the site, then: **iPhone** Safari → Share → **Add to Home Screen**; **Android** Chrome menu → **Install app**. Pulse opens full screen and works offline.

## How it's built

```
site/                    the website (published as-is)
  index.html, styles.css design tokens (colours, spacing, radius) for dark and light
  sw.js, manifest.webmanifest, icons/   offline support and home-screen install
  js/app.js              router (#today, #log, #exercise/12, …) and actions
  js/store.js            the data model: tables, constraints, export/restore
  js/db.js               IndexedDB storage      js/data.js   start-up, v1 migration, seeding
  js/calc.js             pure maths: 1RM, volume, PRs, moving average, consistency, week stats
  js/points.js           weekly points          js/insights.js  next-week suggestions
  js/queries.js          logic over the data (saving workouts, history, templates, Strava merge)
  js/charts.js           SVG line/bar charts with readouts and table views
  js/seed.js, demo.js    default exercise library and templates; demo data
  js/views/*.js          one module per screen
netlify/functions/strava.mjs   Strava sign-in and activity fetching (runs on Netlify and Cloudflare)
netlify/functions/meal-estimate.mjs   AI meal estimates (needs ANTHROPIC_API_KEY)
functions/               Cloudflare Pages adapters + optional password gate (_middleware.js)
lib/password-gate.mjs    the password gate (off unless SITE_PASSWORD is set)
tests/*.test.mjs         unit tests (node --test)
tests/e2e/*.e2e.mjs      browser tests (Playwright)
```

**Data model** (all rows have `id`, `created_at`, `updated_at`; weights in kg and distances in km, converted for display): profile, exercises, workouts, workout_exercises, sets, cardio, body_metrics, recovery_logs, templates, template_exercises, plus meals, water and settings for Pulse's Fuel tab and Strava.

**Differences from the PRD's suggested stack**, as agreed: the site stays plain HTML/CSS/JavaScript on Netlify instead of Next.js + SQLite, because SQLite needs a server with a permanent disk and Netlify doesn't have one. The equivalents are:

| PRD suggestion | Pulse uses |
|---|---|
| SQLite + Drizzle | IndexedDB, with the same tables and constraints |
| Next.js routes | hash routing |
| Tailwind | CSS variables as design tokens |
| Recharts | small SVG charts |
| Zod | shared validation in `store.js` |
| Vitest | Node's built-in test runner |

The trade-off is that data lives on one device unless you export and import. TypeScript, lint and format tooling would add dependencies, so they're left out for now. An optional single-password login protects the site when `SITE_PASSWORD` is set (Cloudflare Pages).
