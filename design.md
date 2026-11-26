# Design

A fitness tracker website, built to look great in a phone's browser, that feels like a sports scoreboard: black screen, bold numbers, one bright green accent, and progress bars everywhere so every week plays out like a game you're trying to win.

The reference image is used for mood only (dark, sporty, dense but tidy). No words, logos, team marks or layouts are copied from it.

## Colours

| Role | Colour | Used for |
|---|---|---|
| Background | Black `#000000` | The whole screen |
| Panel | Very dark grey `#151517` | Cards and rows |
| Raised panel | Dark grey `#1f1f23` | Chips, inputs, the middle label column |
| Divider | `#2a2a2f` | Thin lines between sections |
| Main text | White `#ffffff` | Headings, numbers |
| Secondary text | Light grey `#a1a1a8` | Labels, small details |
| Accent green | `#22d47b` | Active tab underline, progress bars, main buttons, "goal hit" |
| Track | `#33333a` | The empty part of a progress bar |

Each tracking area gets a small colour tag, used only on its icon and bar so screens stay mostly black and green:

- Workouts: green `#22d47b`
- Water: blue `#3ba4ff`
- Nutrition: orange `#ff8a3d`
- Sleep and recovery: violet `#a08cff`
- Strava items: a small orange "via Strava" label (plain text). The Connect button is a plain orange button with text only. Strava's brand guidelines ask sites to use its official "Connect with Strava" button, so swap that in from Strava's developer site if the website is shared beyond personal use.

Warnings use amber `#ffb020`, always with an icon and words, never colour alone.

## Fonts

From Google Fonts:

- **Barlow Condensed**, bold, for headings, tab labels and big numbers. Tall and narrow, like a scoreboard.
- **Barlow**, regular and medium, for everything else.

Sizes on a phone:

- Big score numbers: 44px, bold
- Screen title: 24px, condensed bold
- Tabs: 16px, condensed, uppercase, slightly spaced out
- Body: 16px
- Small labels: 13px, grey

Numbers use even-width digits so totals line up and don't jiggle when they change.

## Spacing and shape

- Built for a phone first (about 390px wide), with a 16px gap at the screen edges. On a laptop the content sits in a centred column up to 480px wide.
- Spacing comes in steps of 4px: 8px inside small things, 12px between rows, 16px inside cards, 24px between sections.
- Cards have gently rounded corners (12px). Chips and buttons are fully rounded pills.
- Rows are separated by thin black gaps, not borders, so a list reads as a stack of tiles.
- Every tap target is at least 44px tall.
- Progress bars are 8px thick with rounded ends. When a goal is hit, the bar fills green and a small check badge appears.

## Main parts

1. **Top bar**: site name, a back arrow where needed, and a round profile button showing a small dot when something needs attention (e.g. Strava sync finished).
2. **Tabs**, uppercase across the top: **TODAY · TRAIN · FUEL · RECOVER**. The active tab is white with a green underline; the others are grey.
3. **Chip row** under the tabs, scrollable sideways: quick filters such as "This week", "Last week", "Month", "Strava".
4. **Weekly scoreboard** (top of TODAY): your week as a match. On the left, *This week* with a big score (points earned from workouts, water, sleep and food goals). On the right, *Goal* with the target score. Below: one long bar showing how close you are, with a short line such as "3 days left: 2 workouts to win the week".
5. **Goal rows**: a stack of tiles, one per goal (WORKOUTS, MINUTES, WATER, PROTEIN, SLEEP, RECOVERY). Each tile is a single column: the goal name at the top left, your actual vs. goal at the top right (e.g. "3 / 5"), a full-width progress bar underneath, and a small line below saying what's left ("2 to go") or "✓ Goal hit". No separate target column: actual and goal live together with their bar.
6. **Workout cards** (TRAIN): pre-set workouts to pick from (e.g. "Full body 30", "5K easy run", "Core blast"), each with a duration, difficulty dots and a green **Start** button. A logged or Strava-imported session gets its own progress bar (planned vs done).
7. **Quick log buttons**: big pill buttons such as "+ Water 8 oz", "+ Meal", "Log sleep", one tap each.
8. **Streak and badges**: a strip showing weeks in a row with the goal hit, plus simple badges earned (first 5K, 7-day water streak). These are flat icons with text.
9. **Notice banner**: a full-width dark strip with an icon for messages like "Connect Strava to import your runs".
10. **Bottom sheet**: a handle bar at the bottom that slides up for details (a workout's exercises, today's meals) without leaving the screen.

## Website, not an app

- It's a normal website: open the link in any browser, phone or laptop. Nothing to install.
- Pages are plain HTML, CSS and JavaScript.
- **Strava connection**: you press *Connect with Strava*, sign in on Strava's own page, and your activities come in as workouts. Strava requires a secret key for this step, which must never sit in the web page, so the site has one small piece of server-side JavaScript that handles only the Strava sign-in and fetching activities. Everything else runs in the browser.
- Your logs (workouts, food, water, sleep) are saved in your browser on that device.

## Feel

- Calm black screen; colour appears only where there's progress.
- Numbers are the heroes: large, bold, and easy to read on a run.
- Small rewards: bars fill smoothly, and a tile flashes green briefly when a goal is reached.
- Readable in sunlight and at night: strong contrast, nothing important in thin grey text.

## v2 additions (from the PRD)

- **Calmer, data-forward Today screen:** the points scoreboard stays at the top. Below it are a few stat cards (a number, a unit, and an arrow comparing with the same point last week), then the weight sparkline, latest records and today's goals.
- **Log workout is the most important screen:** big number boxes that open the number keypad, last session's sets shown as a hint on every exercise, a **Copy last** button, and a sticky **Finish** bar at the bottom.
- **One colour per metric everywhere:**

  | Metric | Colour |
  |---|---|
  | Weight | blue |
  | Measurements | orange |
  | Volume and 1-rep max | green |
  | Sleep | violet |
  | Resting heart rate | red |
  | HRV | aqua |
  | How you feel | amber |

  Colours were checked with a colour-blindness validator, and every chart also has labels, a legend and a "Show as table" view, so meaning never relies on colour alone.
- **Charts:** thin 2px lines, light gridlines, the unit on the axis, a readout when you tap or hover, and 4-week / 12-week / 1-year range toggles.
- **Light theme:** same layout and one accent colour, with darker "ink" greens for text so everything meets WCAG AA contrast. An automated test checks every screen in both themes.
