# KBHC 2027 Startup & Growth Fair Student Guide

A phone-friendly, login-gated website for Kellogg students before and during the KBHC Startup & Growth Fair (Friday, January 22, 2027, White Auditorium, Kellogg Global Hub). Students browse the attending startups like listings, filter, star favorites, and use a map of the room to find each booth.

Built from `KBHC_Startup__Growth_Fair_Guide_PRD.pdf` and seeded with the 2026 booklet (`data/kbhc_2026_companies_seed.csv`, 33 companies).

## What's in it

| PRD | Feature | Where |
|---|---|---|
| F1 | Login gate: Kellogg email + 6-digit code, enforced on the server | `src/pages/Login.tsx`, `supabase/migrations/` |
| F2 | Company directory: cards (1 → 4 columns) with logo tile, HQ pill, stage · funding, hiring badges, booth, star | `src/pages/Directory.tsx`, `src/components/CompanyCard.tsx` |
| F3 | Filters: location, roles, stage, focus area, funding, year founded, Kellogg founder. Live counts, chips, Clear all, URL state. Desktop sidebar; phone full-screen sheet | `src/components/filters.tsx`, `src/lib/filters.ts` |
| F4 | Search (name + description keywords) and sort (name, booth, year, funding) | `src/lib/filters.ts` |
| F5 | Company profile at `/company/<id>`: facts, hiring, about, focus chips, who you'll meet, links, previous/next within the current filters | `src/pages/CompanyPage.tsx` |
| F6 | Favorites + My List (booth order), synced across devices | `src/state/favorites.tsx`, `src/pages/MyList.tsx` |
| F7 | Interactive map: pinch/pan/double-tap, + / − buttons, tap a booth, Show on map, starred and "match my filters" highlighting, search, list view | `src/pages/MapPage.tsx`, `public/map/white-auditorium.svg` |
| F8 | Website / LinkedIn buttons per company and per representative (hidden when missing) | profile page |
| F9 | Admin data update: edit the sheet, one command validates and imports | `scripts/import.ts` |
| F10 | Fair guide page: date, place, schedule, Rules of the Road | `src/pages/Guide.tsx`, `src/content/guide.ts` |
| F11 | Visited checklist (map booths fade, My List progress) | |
| F12 | Export My List: copy, print, email to yourself | `src/pages/MyList.tsx` |
| F13 | Countdown banner, star pop + confetti on first star, playful empty states, Surprise me | |

Not built (P2, per the working agreement to finish P0/P1 first): route planner (F14), private notes (F15; the database already has a `note` column), "questions to ask".

Also: light and dark mode, installable to the home screen, app shell and map work offline once loaded, reduced-motion respected, WCAG AA contrast (tested), 44 px touch targets, no tracking scripts.

## How the login protects the data

A login screen alone doesn't protect a static site, so company data is **never in the public build**:

- Company data lives in Supabase Postgres. Row-level security returns rows only to signed-in users whose email is on the allow list (`allowed_emails`: domains and individual addresses).
- A **Before User Created** auth hook (`public.hook_before_user_created`) refuses accounts for any other email, so a disallowed email never receives a code or a session.
- Logos go in a private Storage bucket and are served with signed URLs.
- Favorites are private: each student can only read and write their own rows.
- `npm run build` fails if company data shows up in `dist/`, and refuses to build in demo mode.

`npm run test:rls` runs the migration on a throwaway local Postgres and checks all of this (signed-out, allowed, disallowed, someone else's favorites, the hook, and adding an allow-list email).

## Run it locally (no accounts needed)

Requires Node 22.18+.

```bash
npm install
npm run dev:demo
```

Open http://localhost:5173. Demo mode fakes Supabase in the browser: sign in with any `@kellogg.northwestern.edu` address and code `123456`. Open a second tab to see stars sync.

## Tests

```bash
npm test           # unit tests: cleaning, filters (incl. PRD's 2026 counts), validation, favorites, countdown, contrast
npm run e2e        # Playwright: login, filters, search/sort, profile, stars, cross-device sync, map, guide (375 px and 1280 px)
npm run test:rls   # Supabase security rules on a local Postgres 16
npm run typecheck && npm run lint
```

## Set up for real (one time)

### Supabase
1. Create a project at supabase.com (free plan). Save the database password somewhere safe.
2. **SQL Editor → New query**: paste all of `supabase/migrations/20261201000000_init.sql` and run it.
3. **Authentication → Auth Hooks → Before User Created**: choose Postgres, schema `public`, function `hook_before_user_created`. This is the rule that only lets Kellogg emails sign up.
4. **Authentication → Sign In / Providers → Email**: keep Email on, set **Email OTP Length = 6**.
5. **Authentication → Emails → Templates**: in both **Confirm signup** (first sign-in) and **Magic Link** (later sign-ins), put the code in the email, e.g. `Your KBHC Fair Guide code is {{ .Token }}`.
6. **Authentication → Emails → SMTP Settings**: turn on custom SMTP with your sender (Resend: host `smtp.resend.com`, port `465`, user `resend`, password = Resend API key; Brevo: `smtp-relay.brevo.com`, port `587`). Add the sender's SPF/DKIM DNS records for your domain, and send test codes to a few Kellogg inboxes.
7. **Authentication → Rate Limits**: raise "emails sent per hour" (it defaults to 30 with custom SMTP) to cover launch day, e.g. 300.
8. **Authentication → URL Configuration**: set Site URL to your site's address.
9. **Project Settings → API Keys**: copy the project URL, the publishable (or legacy anon) key, and the secret (or legacy service_role) key.

### Import the data (on your computer)
Copy `.env.example` to `.env`, fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (the secret key; never commit `.env`), then run `npm install` and `npm run data:import`.

### Hosting on Cloudflare Pages (free, recommended)
1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**, pick this repo.
2. Production branch: the branch holding this code. Framework preset: Vite (or none). **Root directory: `kbhc-fair-guide`**. Build command: `npm run build`. Output directory: `dist`.
3. Environment variables (Production): `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key). `.node-version` pins Node 22.
4. Save and deploy. Every push redeploys. With no `404.html`, Cloudflare serves the app for deep links like `/company/cardiosense`; `public/_headers` sets security headers.

Other hosts: Netlify uses `netlify.toml` (base directory `kbhc-fair-guide`). GitHub Pages needs `SPA_404=1 npm run build` so a `404.html` is written for deep links.

## Updating company data (organizers; no code)

1. Keep one Google Sheet with the columns in `data/companies.csv`, one row per confirmed company.
2. Export as CSV and save over `data/companies.csv`.
3. `npm run data:check` validates it and prints a readable list of problems with line numbers: required fields, stage and focus tags from the allowed lists, valid URLs, LinkedIn link formats (`https://www.linkedin.com/in/…`, `https://www.linkedin.com/company/…`), booth numbers that exist on the map, no duplicate ids or booths, blurbs ≤ 140 characters.
4. `npm run data:import` uploads it (safe to repeat). Add `--prune` to remove companies no longer in the sheet. The footer shows "Directory updated" with the import time.
5. Before launch: `npm run data:check -- --strict` (missing booths and links become errors) and `npm run data:links` (link checker; LinkedIn blocks robots, so those are listed to click by hand).

Sheet notes: hiring flags are `Y` or blank (all blank shows "Roles not yet listed"). Several representatives go in `contact_name_title` separated by `;` ("Name, Title; Name, Title"), with `rep_linkedin_urls` (and optional `rep_past_roles`) in the same order. Logos go in `data/logos/<id>.png` (or .jpg/.webp/.svg). `kellogg_alum_founder` is Yes/No/blank; optional `kellogg_founder_note` for name and class year. Extra sign-in addresses: add rows to the `allowed_emails` table in Supabase, or put them in `data/allowed_emails.csv` (see the example file) and re-import.

**Drafts to approve:** focus-area tags, card blurbs and placeholder booth numbers are listed in `data/DRAFTS.md`, with the data questions from the PRD.

## The map

`public/map/white-auditorium.svg` is a **generic 40-booth placeholder** until the real floor plan arrives. To swap in the real layout, draw each table as one shape with `id="booth-<number>"` (any shape works); landmarks use `class="landmark"` and labels `class="map-label"`. The site draws booth numbers, stars and highlights itself. Booth assignments stay in the sheet.

## Settings

Fair date, time, venue, focus-area list, location groups and "last 3 years" live in `src/lib/config.ts`. Schedule and Rules of the Road text live in `src/content/guide.ts` (draft wording; replace with the 2027 booklet's).

## Stack and choices

Vite + React + TypeScript (strict) + React Router, Tailwind CSS v4 with design tokens (`src/index.css`), Supabase (auth, Postgres with RLS, Storage, Realtime for cross-device stars), `react-zoom-pan-pinch` for the map, Vitest and Playwright. Additions beyond the PRD's table: ESLint (the PRD asks for lint). Filtering, cleaning and validation are pure modules in `src/lib/` shared by the site and the import script, so they're tested once. No LinkedIn API or scraping: links are collected on the company form.

## Handing over to next year's team

Transfer ownership of the Supabase project, the Netlify site and the SMTP account; rotate the service-role key; update `FAIR` in `src/lib/config.ts`; replace `data/companies.csv` and the map; run the tests; import.
