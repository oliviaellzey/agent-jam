# Pulse Fitness Tracker

A phone-friendly website for tracking workouts, goals, food, water, sleep and recovery, with pre-set workouts and automatic workout import from Strava (including Apple Watch workouts that sync to Strava). Every week is a game: earn points by hitting your goals and win the week.

- **Today**: weekly scoreboard (points vs. the score you need to win), goal rows with a progress bar each (workouts, minutes, water, protein, sleep), quick-log buttons, a weeks-won streak, and a suggested next workout.
- **Train**: 10 pre-set workouts to start and tick off exercise by exercise (with a progress bar), manual workout logging, Strava sync, and your recent workouts.
- **Fuel**: water in ounces with +8/+16 oz buttons (goal 84 oz a day), meals with calories and protein, one-tap "add again", and a weekly check grid.
- **Recover**: last night's sleep, an energy and soreness check-in, a recovery score with advice, and a 7-night sleep chart.
- **Me** (top-right button): edit your goals, connect or disconnect Strava, export or import a backup.

Plain HTML, CSS and JavaScript, with no build step. Your logs are saved in your browser on your device. The only server-side code is one small file for Strava sign-in, because Strava requires a secret key that must never be in a web page.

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

## Connect Strava

Strava only lets subscribers create an API application, so you need a Strava subscription for this. To get Apple Watch workouts into Strava automatically, in the Strava iPhone app turn on the Apple Health connection (Settings → Applications, Services, and Devices → Health).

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
