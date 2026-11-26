// Default exercise library and starter templates. Seeding is repeatable:
// it only adds what's missing (matched by name), and never re-adds things you deleted on purpose.

export const EXERCISES = [
  // [name, muscle group, type]
  ['Back Squat', 'legs', 'strength'], ['Front Squat', 'legs', 'strength'], ['Goblet Squat', 'legs', 'strength'],
  ['Deadlift', 'back', 'strength'], ['Romanian Deadlift', 'legs', 'strength'], ['Leg Press', 'legs', 'strength'],
  ['Bulgarian Split Squat', 'legs', 'strength'], ['Reverse Lunge', 'legs', 'strength'], ['Walking Lunge', 'legs', 'strength'],
  ['Leg Curl', 'legs', 'strength'], ['Leg Extension', 'legs', 'strength'], ['Calf Raise', 'legs', 'strength'],
  ['Hip Thrust', 'glutes', 'strength'], ['Glute Bridge', 'glutes', 'strength'],
  ['Bench Press', 'chest', 'strength'], ['Incline Dumbbell Press', 'chest', 'strength'], ['Dumbbell Bench Press', 'chest', 'strength'],
  ['Push-Up', 'chest', 'strength'], ['Chest Fly', 'chest', 'strength'], ['Dip', 'chest', 'strength'],
  ['Pull-Up', 'back', 'strength'], ['Chin-Up', 'back', 'strength'], ['Lat Pulldown', 'back', 'strength'],
  ['Barbell Row', 'back', 'strength'], ['Dumbbell Row', 'back', 'strength'], ['Seated Cable Row', 'back', 'strength'],
  ['Face Pull', 'shoulders', 'strength'], ['Overhead Press', 'shoulders', 'strength'], ['Dumbbell Shoulder Press', 'shoulders', 'strength'],
  ['Lateral Raise', 'shoulders', 'strength'], ['Biceps Curl', 'arms', 'strength'], ['Hammer Curl', 'arms', 'strength'],
  ['Triceps Pushdown', 'arms', 'strength'], ['Overhead Triceps Extension', 'arms', 'strength'],
  ['Plank', 'core', 'strength'], ['Hanging Leg Raise', 'core', 'strength'], ['Cable Crunch', 'core', 'strength'],
  ['Dead Bug', 'core', 'strength'], ['Russian Twist', 'core', 'strength'],
  ['Kettlebell Swing', 'full body', 'strength'], ['Burpee', 'full body', 'strength'],
  ['Run', 'cardio', 'cardio'], ['Bike', 'cardio', 'cardio'], ['Row', 'cardio', 'cardio'], ['Walk', 'cardio', 'cardio'],
  ['Swim', 'cardio', 'cardio'], ['Jump Rope', 'cardio', 'cardio'], ['Stair Climber', 'cardio', 'cardio'],
];

export const TEMPLATES = [
  ['Full Body A', 'Whole body, 3 days a week', [['Back Squat', 3, 5], ['Bench Press', 3, 5], ['Barbell Row', 3, 8], ['Plank', 3, 1]]],
  ['Full Body B', 'Alternate with Full Body A', [['Deadlift', 1, 5], ['Overhead Press', 3, 5], ['Pull-Up', 3, 8], ['Hanging Leg Raise', 3, 10]]],
  ['Upper Body', 'Chest, back, shoulders, arms', [['Bench Press', 4, 8], ['Lat Pulldown', 4, 10], ['Overhead Press', 3, 8], ['Seated Cable Row', 3, 12], ['Biceps Curl', 3, 12], ['Triceps Pushdown', 3, 12]]],
  ['Leg Day', 'Quads, hamstrings, glutes', [['Back Squat', 5, 5], ['Romanian Deadlift', 3, 8], ['Bulgarian Split Squat', 3, 8], ['Hip Thrust', 3, 10], ['Calf Raise', 3, 15]]],
  ['Core Blast', 'Short core session', [['Dead Bug', 3, 10], ['Plank', 3, 1], ['Russian Twist', 3, 20], ['Hanging Leg Raise', 3, 10]]],
];

/** Add any default exercises that are missing. Returns how many were added. */
export function seedExercises(store) {
  const have = new Set(store.t.exercises.map((e) => e.name.toLowerCase()));
  let added = 0;
  for (const [name, muscle_group, type] of EXERCISES) {
    if (have.has(name.toLowerCase())) continue;
    store.insert('exercises', { name, muscle_group, type });
    added++;
  }
  return added;
}

/** Add the starter templates once (not again if you later delete them). */
export function seedTemplates(store) {
  if (store.setting('seeded_templates')) return 0;
  const id = (name) => store.t.exercises.find((e) => e.name.toLowerCase() === name.toLowerCase())?.id;
  let added = 0;
  for (const [name, notes, items] of TEMPLATES) {
    if (store.t.templates.some((t) => t.name === name)) continue;
    const tpl = store.insert('templates', { name, notes });
    items.forEach(([ex, sets, reps], position) => {
      const exercise_id = id(ex);
      if (exercise_id) store.insert('template_exercises', { template_id: tpl.id, exercise_id, position, target_sets: sets, target_reps: reps });
    });
    added++;
  }
  store.setSetting('seeded_templates', true);
  return added;
}

export function seedAll(store) {
  return { exercises: seedExercises(store), templates: seedTemplates(store) };
}
