// The library of ready-made workouts. Add your own by copying an entry.
// level: 1 easy · 2 medium · 3 hard

export const PRESETS = [
  {
    id: 'full-body-30', name: 'Full body 30', type: 'strength', durationMin: 30, level: 2,
    focus: 'Whole body, dumbbells or bodyweight',
    exercises: [
      ['Warm-up: jumping jacks + arm circles', '3 min'],
      ['Goblet squat', '3 × 10'],
      ['Push-ups', '3 × 8–12'],
      ['Dumbbell row', '3 × 10 each side'],
      ['Reverse lunge', '3 × 8 each leg'],
      ['Plank', '3 × 40 s'],
      ['Cool-down stretch', '3 min'],
    ],
  },
  {
    id: 'upper-push-pull', name: 'Upper body', type: 'strength', durationMin: 40, level: 2,
    focus: 'Chest, back, shoulders, arms',
    exercises: [
      ['Warm-up: band pull-aparts', '2 × 15'],
      ['Bench or floor press', '4 × 8'],
      ['Pull-ups or lat pulldown', '4 × 6–10'],
      ['Overhead press', '3 × 8'],
      ['Seated cable or band row', '3 × 12'],
      ['Biceps curl + triceps extension', '3 × 12 each'],
    ],
  },
  {
    id: 'leg-day', name: 'Leg day', type: 'strength', durationMin: 45, level: 3,
    focus: 'Quads, hamstrings, glutes',
    exercises: [
      ['Warm-up: bodyweight squats + leg swings', '3 min'],
      ['Back squat', '5 × 5'],
      ['Romanian deadlift', '3 × 8'],
      ['Bulgarian split squat', '3 × 8 each leg'],
      ['Hip thrust', '3 × 10'],
      ['Calf raise', '3 × 15'],
    ],
  },
  {
    id: 'core-blast', name: 'Core blast', type: 'strength', durationMin: 15, level: 1,
    focus: 'Abs and lower back, no equipment',
    exercises: [
      ['Dead bug', '3 × 10 each side'],
      ['Side plank', '3 × 30 s each side'],
      ['Bicycle crunch', '3 × 20'],
      ['Bird dog', '3 × 10 each side'],
      ['Hollow hold', '3 × 20 s'],
    ],
  },
  {
    id: 'easy-5k', name: '5K easy run', type: 'run', durationMin: 30, level: 1,
    focus: 'Relaxed pace: you can hold a conversation',
    exercises: [
      ['Walk to warm up', '5 min'],
      ['Easy run', '5 km'],
      ['Walk + calf and hip stretch', '5 min'],
    ],
  },
  {
    id: 'intervals', name: 'Run intervals', type: 'run', durationMin: 40, level: 3,
    focus: 'Speed: fast repeats with jog recoveries',
    exercises: [
      ['Easy jog warm-up', '10 min'],
      ['Strides', '4 × 20 s'],
      ['Fast 400 m, 90 s jog between', '6 rounds'],
      ['Easy jog cool-down', '10 min'],
    ],
  },
  {
    id: 'hiit-20', name: 'HIIT 20', type: 'hiit', durationMin: 20, level: 3,
    focus: '40 s on, 20 s off, 4 rounds',
    exercises: [
      ['Warm-up: march + high knees', '3 min'],
      ['Burpees', '4 × 40 s'],
      ['Mountain climbers', '4 × 40 s'],
      ['Jump squats', '4 × 40 s'],
      ['Skater hops', '4 × 40 s'],
    ],
  },
  {
    id: 'endurance-ride', name: 'Endurance ride', type: 'ride', durationMin: 60, level: 2,
    focus: 'Steady effort on the bike, indoors or out',
    exercises: [
      ['Easy spin warm-up', '10 min'],
      ['Steady ride (moderate effort)', '40 min'],
      ['Easy spin cool-down', '10 min'],
    ],
  },
  {
    id: 'mobility-20', name: 'Mobility flow', type: 'mobility', durationMin: 20, level: 1,
    focus: 'Recovery day: loosen hips, back and shoulders',
    exercises: [
      ['Cat-cow', '1 min'],
      ['World\'s greatest stretch', '5 each side'],
      ['90/90 hip switches', '10 total'],
      ['Thread the needle', '5 each side'],
      ['Couch stretch', '1 min each side'],
      ['Child\'s pose + deep breathing', '2 min'],
    ],
  },
  {
    id: 'recovery-walk', name: 'Recovery walk', type: 'walk', durationMin: 30, level: 1,
    focus: 'Gentle movement to help your legs recover',
    exercises: [
      ['Easy walk', '25 min'],
      ['Light stretch', '5 min'],
    ],
  },
];

export const TYPES = {
  strength: ['Strength', '🏋️'],
  run: ['Run', '🏃'],
  ride: ['Ride', '🚴'],
  swim: ['Swim', '🏊'],
  walk: ['Walk', '🚶'],
  hike: ['Hike', '🥾'],
  hiit: ['HIIT', '🔥'],
  mobility: ['Mobility', '🧘'],
  row: ['Row', '🚣'],
  other: ['Other', '⏱️'],
};
