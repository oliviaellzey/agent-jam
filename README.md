# Pulse Fitness Tracker

A phone-friendly website for tracking workouts, goals, food, water, sleep and recovery, with pre-set workouts, automatic workout import from Apple Health (Apple Watch) through a free iPhone Shortcut, and an optional Strava connection. Every week is a game: earn points by hitting your goals and win the week.

- **Today**: weekly scoreboard (points vs. the score you need to win), goal rows with a progress bar each (workouts, minutes, water, protein, sleep), quick-log buttons, a weeks-won streak, and a suggested next workout.
- **Train**: 10 pre-set workouts to start and tick off exercise by exercise (with a progress bar), manual workout logging, Apple Health import, and your recent workouts.
- **Fuel**: water with +250/+500 ml buttons, meals with calories and protein, one-tap "add again", and a weekly check grid.
- **Recover**: last night's sleep, an energy and soreness check-in, a recovery score with advice, and a 7-night sleep chart.
- **Me** (top-right button): edit your goals, see Apple Health setup steps, export or import a backup.

Plain HTML, CSS and JavaScript, with no build step. Your logs are saved in your browser on your device. The only server-side code is one small, optional file for Strava sign-in.

## What's in the folder

```
site/                   the website (this is what Netlify publishes)
  index.html, styles.css
  js/app.js             screens, buttons, forms, saving
  js/logic.js           points, streaks, recovery score, Strava merge
  js/presets.js         the pre-set workout library (add your own here)
netlify/functions/strava.mjs   Strava sign-in and activity fetching
netlify.toml            tells Netlify where things are
tests/                  automated checks (run: npm test)
idea.md, design.md      the brief and the design notes
sample.html             the approved sample screen
references/             the visual reference image
```

## Put it online with Netlify

The Strava file needs Netlify Functions. Netlify's drag-and-drop upload doesn't include functions, so use one of these instead.

**Option A: from GitHub (easiest to keep updated)**

1. Put this folder in a GitHub repository.
2. In Netlify: **Add new site → Import an existing project → GitHub**, then pick the repository.
3. Leave the build command empty; Netlify reads `netlify.toml` for the rest. Click **Deploy**.

**Option B: from your computer with the Netlify CLI**

```bash
npx netlify-cli login
```

```bash
npx netlify-cli deploy --prod
```

Run these inside this folder. The first time, choose "Create & configure a new site".

You'll get an address like `https://your-site.netlify.app`. Open it on your phone. To get a home-screen icon, use Safari's **Share → Add to Home Screen** (on Android, Chrome's menu → **Add to Home screen**).

## Bring in Apple Watch workouts (free)

Apple only lets apps on the iPhone read Apple Health, so the site uses a Shortcut you build once in Apple's free **Shortcuts** app. It finds your workouts from the last 7 days, puts them in a link, and opens Pulse, which adds any new ones. That includes Apple Watch workouts and anything other apps (Strava, Peloton…) save to Health. Running it again never adds a workout twice, and an import can be undone.

Full step-by-step instructions are built into the site: **Train → Apple Health → Set up**, or **Me → Setup steps**. In short:

1. **Find Workouts** (filter: Start Date is in the last 7 days)
2. **Repeat with Each**, then inside it:
   - **Format Date**: Repeat Item's Start Date, as ISO 8601 with time
   - **Text**: `Formatted Date | Type | Duration | Distance | Active Energy`, using the Repeat Item's details
3. **Combine Text**: Repeat Results, with New Lines
4. **URL Encode**
5. **Text**: `https://pulse-fitness-tracker.netlify.app/#import=`, followed straight away by the URL Encoded Text
6. **Open URLs**
7. **Automation tab**: Time of Day, Daily, Run Immediately, then choose the Shortcut

The workouts travel inside the link, after the `#`, which browsers never send to the server, so your Health data stays on your phone. The site understands the different ways iOS writes durations and distances ("32:15", "1 hr, 5 min", "5.2 km", "3.1 mi").

## Optional: connect Strava

Strava's API requires a Strava subscription, so this part is optional. Apple Watch workouts already reach Pulse through Apple Health, and if Strava saves its activities to Apple Health, those come through too. If you do subscribe:

1. Go to <https://www.strava.com/settings/api> and create an API application. Any name works; for **Website**, enter your Netlify address.
2. Set **Authorization Callback Domain** to your Netlify domain only, e.g. `your-site.netlify.app` (no `https://`).
3. In Netlify: **Site configuration → Environment variables**, add:
   - `STRAVA_CLIENT_ID`: from the Strava page
   - `STRAVA_CLIENT_SECRET`: from the Strava page
   - `SESSION_SECRET`: any long random text. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
4. Redeploy: **Deploys → Trigger deploy**.
5. On the site, tap **Connect** and approve on Strava's page. Your last year of activities is imported, and new ones sync automatically when you open the site (at most every 30 minutes), or when you tap **Sync**.

Good to know:

- If an activity matches a workout you logged yourself (same day and type), the two are linked instead of counted twice.
- Editing an imported workout is safe; syncing won't overwrite your changes.
- A new Strava API app can only be used by the person who created it. That's fine for personal use; Strava has a review process for sharing it with more people.

## Points

| Earn | Points |
|---|---|
| Each workout, up to your weekly goal | 100 |
| Hit your weekly minutes | 100 |
| Each day you hit your water goal | 20 |
| Each day you hit your protein goal | 20 |
| Each night you hit your sleep goal | 20 |

Reach 80% of the possible points to win the week. With the default goals that's 740 of 920.

## Your data

Logs live in the browser's storage on the device you use. They aren't uploaded anywhere. Strava tokens are kept in an encrypted cookie that only the Strava function can read. To move to another phone or browser, use **Me → Export backup**, then **Import backup** on the new device. Clearing your browser's site data deletes your logs, so export a backup now and then.

## Run the tests

```bash
npm test
```
