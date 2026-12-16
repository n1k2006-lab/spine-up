// Рантайм-тесты ядра SpineUp без зависимостей: node scripts/test-core.mjs
//
// localStorage подменяется in-memory реализацией, поэтому storage.js,
// progression.js и workout.js работают так же, как в браузере.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
}

globalThis.localStorage = new MemoryStorage();

const storage = await import('../js/storage.js');
const progression = await import('../js/progression.js');
const chart = await import('../js/chart.js');
const notifications = await import('../js/notifications.js');
const { buildWorkoutItems, WorkoutSession } = await import('../js/workout.js');

const results = [];
const asyncTests = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, error: err });
  }
}

// Асинхронные тесты (моки Capacitor) собираем отдельно и прогоняем после синхронных.
function testAsync(name, fn) {
  asyncTests.push({ name, fn });
}

function freshState() {
  localStorage.clear();
  return storage.loadState();
}

// ---------- обратная совместимость ----------

test('старый JSON-бэкап без новых полей загружается с дефолтами', () => {
  const legacy = {
    version: 1,
    settings: { sound: false, vibrate: true },
    days: {
      '2024-01-01': { exercises: { plank: { sets: 3, amount: 45, done: true } }, habits: {} }
    },
    heights: {
      '2024-01-01': { morning: 176, evening: 175, note: 'тест', updatedAt: '2024-01-01T00:00:00.000Z' }
    }
  };

  const state = storage.parseImportJson(JSON.stringify(legacy));

  assert.deepEqual(state.exerciseOverrides, {});
  assert.deepEqual(state.customExercises, []);
  assert.deepEqual(state.progressionDismissed, {});
  assert.equal(state.settings.sound, false);
  assert.equal(state.settings.profile, 'all');
  assert.equal(state.settings.includeExtraBlock, true);
  assert.equal(state.days['2024-01-01'].exercises.plank.sets, 3);
  assert.equal(state.heights['2024-01-01'].morning, 176);
});

test('битые значения новых полей отбрасываются при импорте', () => {
  const state = storage.parseImportJson(
    JSON.stringify({
      days: {},
      exerciseOverrides: { plank: { targetSets: 'abc', defaultAmount: 60 }, bad: null },
      customExercises: [{ id: 'not_custom' }, null, { id: 'custom_1', title: '' }],
      progressionDismissed: { plank: 'вчера', cobra: '2024-05-01' }
    })
  );

  assert.deepEqual(state.exerciseOverrides, { plank: { defaultAmount: 60 } });
  assert.equal(state.customExercises.length, 1);
  assert.equal(state.customExercises[0].id, 'custom_1');
  assert.deepEqual(state.progressionDismissed, { cobra: '2024-05-01' });
});

// ---------- редактор целей ----------

test('переопределение цели меняет эффективный список, запись дня и прогресс', () => {
  const state = freshState();

  const before = storage.getEffectiveExerciseList(state).find((ex) => ex.id === 'plank');
  assert.equal(before.targetSets, 3);
  assert.equal(before.defaultAmount, 45);

  const saved = storage.setExerciseOverride(state, 'plank', { targetSets: 4, defaultAmount: 60 });
  assert.equal(saved, true);
  assert.deepEqual(state.exerciseOverrides.plank, { targetSets: 4, defaultAmount: 60 });

  const after = storage.getEffectiveExerciseList(state).find((ex) => ex.id === 'plank');
  assert.equal(after.targetSets, 4);
  assert.equal(after.defaultAmount, 60);
  assert.match(after.targetText, /4 подхода по 60 сек/);

  const today = storage.getTodayKey();
  const day = storage.ensureDayData(state, today);
  assert.equal(day.exercises.plank.amount, 60);

  const beforeStats = storage.getDayCompletion(state, today);
  day.exercises.plank.sets = 4;
  day.exercises.plank.done = true;
  const afterStats = storage.getDayCompletion(state, today);
  assert.equal(afterStats.completedCount, beforeStats.completedCount + 1);

  // Сброс к стандарту удаляет переопределение
  assert.equal(storage.resetExerciseOverride(state, 'plank'), true);
  assert.equal(storage.getEffectiveExerciseList(state).find((ex) => ex.id === 'plank').targetSets, 3);
  assert.equal(state.exerciseOverrides.plank, undefined);
});

test('цель, равная стандарту, не создаёт лишний оверрайд', () => {
  const state = freshState();
  storage.setExerciseOverride(state, 'cobra', { targetSets: 3, defaultAmount: 30 });
  assert.equal(state.exerciseOverrides.cobra, undefined);
});

// ---------- свои упражнения ----------

test('своё упражнение попадает в чек-лист и очередь авто-тренировки', () => {
  const state = freshState();

  const exercise = storage.addCustomExercise(state, {
    title: 'Наклон к стене',
    categoryType: 'strength',
    metricType: 'reps',
    targetSets: 2,
    defaultAmount: 8,
    profiles: ['morning', 'evening'],
    tip: 'Держи спину ровно'
  });

  assert.match(exercise.id, /^custom_\d+/);
  assert.equal(exercise.isCustom, true);
  assert.equal(exercise.image, 'assets/img/custom-exercise.svg');
  assert.deepEqual(exercise.profiles, ['all', 'morning', 'evening']);
  assert.equal(exercise.unit, 'повт.');
  assert.equal(exercise.amountStep, 1);

  const today = storage.getTodayKey();
  const list = storage.getEffectiveExerciseList(state, { profile: 'morning', includeExtraBlock: true });
  assert.ok(list.some((ex) => ex.id === exercise.id));

  const day = storage.ensureDayData(state, today);
  assert.equal(day.exercises[exercise.id].amount, 8);

  const items = buildWorkoutItems(state, today, list);
  const customItems = items.filter((item) => item.exerciseId === exercise.id);
  assert.equal(customItems.length, 2);
  assert.equal(customItems[0].amount, 8);
});

test('удаление своего упражнения не ломает прошлую историю', () => {
  const state = freshState();
  const exercise = storage.addCustomExercise(state, {
    title: 'Наклон к стене',
    metricType: 'reps',
    targetSets: 2,
    defaultAmount: 8,
    profiles: ['morning']
  });

  const today = storage.getTodayKey();
  const day = storage.ensureDayData(state, today);
  day.exercises[exercise.id].sets = 2;
  day.exercises[exercise.id].done = true;
  assert.equal(storage.dayHasActivity(state, today), true);

  assert.equal(storage.deleteCustomExercise(state, exercise.id), true);
  assert.ok(!storage.getEffectiveExerciseList(state).some((ex) => ex.id === exercise.id));
  assert.equal(state.days[today].exercises[exercise.id].sets, 2);
  assert.equal(storage.dayHasActivity(state, today), true);
  assert.equal(storage.calculateStreak(state), 1);
});

test('своё упражнение фильтруется по профилям', () => {
  const state = freshState();
  const eveningOnly = storage.addCustomExercise(state, {
    title: 'Вечернее вытяжение',
    metricType: 'time',
    targetSets: 2,
    defaultAmount: 40,
    profiles: ['evening']
  });

  const morning = storage.getEffectiveExerciseList(state, { profile: 'morning', includeExtraBlock: true });
  const evening = storage.getEffectiveExerciseList(state, { profile: 'evening', includeExtraBlock: true });

  assert.ok(!morning.some((ex) => ex.id === eveningOnly.id));
  assert.ok(evening.some((ex) => ex.id === eveningOnly.id));
});

// ---------- авто-тренировка: порядок подходов ----------

function fullExerciseList(state) {
  return storage.getEffectiveExerciseList(state, { profile: 'all', includeExtraBlock: true });
}

test('buildWorkoutItems: режим circuit идёт кругами — 1-е подходы, затем 2-е и 3-и', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = fullExerciseList(state);

  const items = buildWorkoutItems(state, today, list, { mode: 'circuit' });
  const expectedTotal = list.reduce((sum, ex) => sum + ex.targetSets, 0);

  assert.equal(items.length, expectedTotal);
  assert.ok(items.every((item) => item.totalRounds === 3), 'кругов столько же, сколько максимум подходов');

  // В каждом круге упражнение встречается не более одного раза
  for (const round of [1, 2, 3]) {
    const ids = items.filter((item) => item.round === round).map((item) => item.exerciseId);
    assert.equal(new Set(ids).size, ids.length);
  }

  // Первый круг — по одному первому подходу каждого упражнения в порядке списка
  const firstRound = items.slice(0, list.length);
  assert.deepEqual(firstRound.map((item) => item.exerciseId), list.map((ex) => ex.id));
  assert.ok(firstRound.every((item) => item.round === 1 && item.setNumber === 1));

  // Номера кругов не убывают
  const rounds = items.map((item) => item.round);
  assert.deepEqual(rounds, [...rounds].sort((a, b) => a - b));

  // В третьем круге нет упражнения с двумя подходами (jaw_relax)
  const thirdRound = items.filter((item) => item.round === 3);
  assert.equal(thirdRound.length, list.filter((ex) => ex.targetSets >= 3).length);
  assert.ok(!thirdRound.some((item) => item.exerciseId === 'jaw_relax'));
});

test('buildWorkoutItems: circuit при 1 выполненном подходе пропускает упражнение в 1-м круге', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = fullExerciseList(state);

  const day = storage.ensureDayData(state, today);
  day.exercises.plank.sets = 1;
  day.exercises.plank.amount = 60;

  const items = buildWorkoutItems(state, today, list, { mode: 'circuit' });
  const plankItems = items.filter((item) => item.exerciseId === 'plank');

  assert.deepEqual(plankItems.map((item) => item.round), [2, 3]);
  assert.deepEqual(plankItems.map((item) => item.setNumber), [2, 3]);
  assert.ok(plankItems.every((item) => item.amount === 60));

  // Первый круг короче на один шаг, второй — полный
  assert.equal(items.filter((item) => item.round === 1).length, list.length - 1);
  assert.equal(items.filter((item) => item.round === 2).length, list.length);
  assert.equal(items.length, list.reduce((sum, ex) => sum + ex.targetSets, 0) - 1);
});

test('buildWorkoutItems: режим sets сохраняет все подходы упражнения подряд', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = fullExerciseList(state);

  const items = buildWorkoutItems(state, today, list, { mode: 'sets' });
  const expectedOrder = list.flatMap((ex) => Array.from({ length: ex.targetSets }, () => ex.id));

  assert.deepEqual(items.map((item) => item.exerciseId), expectedOrder);
  assert.deepEqual(
    items.filter((item) => item.exerciseId === 'plank').map((item) => item.setNumber),
    [1, 2, 3]
  );

  const first = items[0];
  assert.equal(first.round, 1);
  assert.equal(first.totalRounds, first.totalSets);
});

test('WorkoutSession.getView().item отдаёт анимацию, технику, совет и номер круга', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = fullExerciseList(state);
  const items = buildWorkoutItems(state, today, list, { mode: 'circuit' });

  const session = new WorkoutSession({ state, dateKey: today, items });
  const view = session.getView();

  assert.equal(view.item.exerciseId, 'dead_hang');
  assert.equal(view.item.animation, 'assets/img/dead-hang.gif');
  assert.equal(view.item.image, 'assets/img/dead-hang.jpg');
  assert.ok(Array.isArray(view.item.steps) && view.item.steps.length > 0);
  assert.equal(typeof view.item.tip, 'string');
  assert.ok(view.item.tip.length > 0);
  assert.equal(view.item.round, 1);
  assert.equal(view.item.totalRounds, 3);
});

test('история при выключенном доп-блоке даёт 100%, когда закрыты 6 базовых упражнений', () => {
  const state = freshState();
  const yesterday = storage.shiftDateKey(storage.getTodayKey(), -1);

  state.settings.includeExtraBlock = false;
  const day = storage.ensureDayData(state, yesterday);

  for (const exercise of storage.getAllExerciseDefs(state)) {
    if (exercise.isExtraBlock) continue;
    day.exercises[exercise.id].sets = exercise.targetSets;
    day.exercises[exercise.id].done = true;
  }

  const stats = storage.getDayCompletion(state, yesterday);
  assert.equal(stats.totalCount, 6);
  assert.equal(stats.completedCount, 6);
  assert.equal(stats.percent, 100);
  assert.equal(stats.isFull, true);

  // Включённый доп-блок снова тянет шею и челюсть в знаменатель
  state.settings.includeExtraBlock = true;
  const withExtra = storage.getDayCompletion(state, yesterday);
  assert.equal(withExtra.totalCount, 8);
  assert.equal(withExtra.percent, 75);
});


// ---------- мягкая автопрогрессия ----------

function markPlankDone(state, dateKey, targetSets) {
  const day = storage.ensureDayData(state, dateKey);
  day.exercises.plank.sets = targetSets;
  day.exercises.plank.done = true;
}

test('автопрогрессия срабатывает на 3-й день подряд', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = storage.getEffectiveExerciseList(state);
  const targetSets = list.find((ex) => ex.id === 'plank').targetSets;

  for (const key of [today, storage.shiftDateKey(today, -1), storage.shiftDateKey(today, -2)]) {
    markPlankDone(state, key, targetSets);
  }
  storage.saveState(state);

  const suggestion = progression
    .getProgressionSuggestions(state, list, { todayKey: today })
    .find((item) => item.exerciseId === 'plank');

  assert.ok(suggestion, 'на 3-й день должно появиться предложение');
  assert.equal(suggestion.currentAmount, 45);
  assert.equal(suggestion.nextAmount, 50);
  assert.equal(suggestion.unit, 'сек');
  assert.equal(suggestion.days, 3);
});

test('двух дней подряд недостаточно для предложения', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = storage.getEffectiveExerciseList(state);
  const targetSets = list.find((ex) => ex.id === 'plank').targetSets;

  markPlankDone(state, today, targetSets);
  markPlankDone(state, storage.shiftDateKey(today, -1), targetSets);
  storage.saveState(state);

  assert.equal(progression.getProgressionSuggestions(state, list, { todayKey: today }).length, 0);
});

test('«Поднять» пишет цель и обновляет значение на сегодня, если подходов нет', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = storage.getEffectiveExerciseList(state);
  const targetSets = list.find((ex) => ex.id === 'plank').targetSets;

  // Сегодня ещё не начинали: 3 последних активных дня — вчера и ранее.
  for (const key of [1, 2, 3].map((delta) => storage.shiftDateKey(today, -delta))) {
    markPlankDone(state, key, targetSets);
  }
  const todayEntry = storage.ensureDayData(state, today).exercises.plank;
  todayEntry.sets = 0;
  todayEntry.done = false;
  storage.saveState(state);

  const suggestion = progression
    .getProgressionSuggestions(state, list, { todayKey: today })
    .find((item) => item.exerciseId === 'plank');
  assert.ok(suggestion);

  assert.equal(progression.applyProgressionSuggestion(state, suggestion), true);
  assert.equal(state.exerciseOverrides.plank.defaultAmount, 50);
  assert.equal(state.days[today].exercises.plank.amount, 50);
  assert.equal(state.progressionDismissed.plank, today);
  assert.equal(
    progression.getProgressionSuggestions(state, list, { todayKey: today }).length,
    0,
    'после принятия предложение не должно повторяться'
  );
});


test('«Позже» откладывает предложение на 3 дня', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const list = storage.getEffectiveExerciseList(state);
  const targetSets = list.find((ex) => ex.id === 'plank').targetSets;

  for (const key of [today, storage.shiftDateKey(today, -1), storage.shiftDateKey(today, -2)]) {
    markPlankDone(state, key, targetSets);
  }

  progression.dismissProgressionSuggestion(state, 'plank', today);
  assert.equal(state.progressionDismissed.plank, today);
  assert.equal(progression.getProgressionSuggestions(state, list, { todayKey: today }).length, 0);

  const inTwoDays = storage.shiftDateKey(today, 2);
  assert.equal(
    progression.getProgressionSuggestions(state, list, { todayKey: inTwoDays }).length,
    0,
    'в течение 3 дней предложение не повторяется'
  );

  const inThreeDays = storage.shiftDateKey(today, 3);
  assert.equal(
    progression
      .getProgressionSuggestions(state, list, { todayKey: inThreeDays })
      .some((item) => item.exerciseId === 'plank'),
    true,
    'через 3 дня предложение снова доступно'
  );
});

test('потолок прогрессии не превышается (180 сек)', () => {
  const state = freshState();
  const today = storage.getTodayKey();
  const targetSets = storage.getEffectiveExerciseList(state).find((ex) => ex.id === 'plank').targetSets;

  storage.setExerciseOverride(state, 'plank', { defaultAmount: 178 });
  const list = storage.getEffectiveExerciseList(state);

  for (const key of [today, storage.shiftDateKey(today, -1), storage.shiftDateKey(today, -2)]) {
    const day = storage.ensureDayData(state, key);
    day.exercises.plank.sets = targetSets;
    day.exercises.plank.done = true;
  }

  const suggestion = progression
    .getProgressionSuggestions(state, list, { todayKey: today })
    .find((item) => item.exerciseId === 'plank');

  assert.ok(suggestion);
  assert.equal(suggestion.nextAmount, 180);
});

// ---------- график ----------

test('серии графика строятся, ограничиваются периодом и считают просадку', () => {
  const heights = {
    '2024-01-01': { morning: 176.2, evening: 175.1 },
    '2024-01-02': { morning: 176.4, evening: 175.3 },
    '2024-01-03': { morning: 176.6, evening: 175 }
  };

  const all = chart.buildHeightSeries(heights, { rangeDays: 0 });
  assert.equal(all.points.length, 3);
  assert.equal(all.hasEnoughData, true);
  assert.ok(Math.abs(all.averageDiff - 1.2666667) < 0.001);
  assert.equal(chart.formatShortHeightDate('2024-01-03'), '03.01');

  const limited = chart.buildHeightSeries(heights, { rangeDays: 2 });
  assert.equal(limited.points.length, 2);
  assert.equal(limited.points[0].dateKey, '2024-01-02');

  const single = chart.buildHeightSeries({ '2024-01-01': { morning: 176, evening: null } });
  assert.equal(single.hasEnoughData, false);
  assert.equal(single.points[0].evening, null);
});


test('новое своё упражнение не ломает 100% прошлых дней', () => {
  const state = freshState();
  const yesterday = storage.shiftDateKey(storage.getTodayKey(), -1);
  const day = storage.ensureDayData(state, yesterday);

  for (const exercise of storage.getAllExerciseDefs(state)) {
    if (exercise.isCustom) continue;
    day.exercises[exercise.id].sets = exercise.targetSets;
    day.exercises[exercise.id].done = true;
  }

  const before = storage.getDayCompletion(state, yesterday);
  assert.equal(before.isFull, true);

  storage.addCustomExercise(state, {
    title: 'Новое',
    metricType: 'time',
    targetSets: 1,
    defaultAmount: 10,
    profiles: ['morning']
  });

  const after = storage.getDayCompletion(state, yesterday);
  assert.equal(after.totalCount, before.totalCount);
  assert.equal(after.isFull, true);
  assert.equal(storage.dayHasActivity(state, yesterday), true);
});

// ---------- персистентность и импорты ----------

test('новые поля сохраняются и читаются из localStorage', () => {
  const state = freshState();
  storage.addCustomExercise(state, {
    title: 'Своё',
    metricType: 'time',
    targetSets: 2,
    defaultAmount: 20,
    profiles: ['evening']
  });
  storage.setExerciseOverride(state, 'cobra', { targetSets: 2, defaultAmount: 45 });
  progression.dismissProgressionSuggestion(state, 'cobra');

  const loaded = storage.loadState();
  assert.equal(loaded.customExercises.length, 1);
  assert.equal(loaded.customExercises[0].title, 'Своё');
  assert.deepEqual(loaded.exerciseOverrides.cobra, { targetSets: 2, defaultAmount: 45 });
  assert.equal(loaded.progressionDismissed.cobra, storage.getTodayKey());
});

test('в js/ нет bare-imports (ни @capacitor, ни node_modules)', () => {
  const dir = new URL('../js/', import.meta.url);

  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.js')) continue;
    const text = readFileSync(new URL(name, dir), 'utf8');
    // Комментарии не считаем: в native.js bare-import упомянут только в пояснении.
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');

    for (const match of code.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      const spec = match[1];
      assert.ok(spec.startsWith('.') || spec.startsWith('/'), `${name}: найден bare-import «${spec}»`);
    }
  }
});

// ---------- локальные напоминания (Android) ----------

test('settings.reminders: дефолты для старого localStorage и бэкапа без напоминаний', () => {
  localStorage.clear();
  const fresh = storage.loadState();

  assert.deepEqual(fresh.settings.reminders, {
    morningHeight: { enabled: false, time: '08:00' },
    eveningWorkout: { enabled: false, time: '21:00' },
    posturePing: { enabled: false, times: ['13:00', '17:00'] }
  });

  // Старая запись в localStorage без поля reminders
  localStorage.setItem(
    'spineup_data_v1',
    JSON.stringify({ version: 1, settings: { sound: false, vibrate: true }, days: {} })
  );
  const loaded = storage.loadState();
  assert.deepEqual(loaded.settings.reminders, storage.DEFAULT_REMINDERS);
  assert.equal(loaded.settings.sound, false);

  // Старый JSON-бэкап без поля reminders
  const imported = storage.parseImportJson(JSON.stringify({ settings: { sound: true }, days: {} }));
  assert.deepEqual(imported.settings.reminders, storage.DEFAULT_REMINDERS);
});

test('settings.reminders: невалидное время (99:99) откатывается к дефолту', () => {
  const imported = storage.parseImportJson(
    JSON.stringify({
      days: {},
      settings: {
        reminders: {
          morningHeight: { enabled: true, time: '99:99' },
          eveningWorkout: { enabled: 'yes', time: '25:00' },
          posturePing: { enabled: true, times: ['17:30', '8:5', '13:00'] }
        }
      }
    })
  );

  assert.deepEqual(imported.settings.reminders.morningHeight, { enabled: true, time: '08:00' });
  assert.deepEqual(imported.settings.reminders.eveningWorkout, { enabled: false, time: '21:00' });
  // Валидные значения сохраняются по порядку, мусор отбрасывается
  assert.deepEqual(imported.settings.reminders.posturePing, {
    enabled: true,
    times: ['17:30', '13:00']
  });

  // Дефолты не мутируются нормализацией
  assert.deepEqual(storage.DEFAULT_REMINDERS.posturePing.times, ['13:00', '17:00']);
  assert.equal(storage.isValidReminderTime('08:00'), true);
  assert.equal(storage.isValidReminderTime('8:00'), false);
  assert.equal(storage.isValidReminderTime('24:00'), false);
});

test('buildReminderPayloads: выключено всё → 0, включено всё → 4 уведомления', () => {
  assert.deepEqual(notifications.buildReminderPayloads(storage.DEFAULT_REMINDERS), []);
  assert.deepEqual(notifications.buildReminderPayloads(undefined), []);

  const payloads = notifications.buildReminderPayloads({
    morningHeight: { enabled: true, time: '07:30' },
    eveningWorkout: { enabled: true, time: '21:45' },
    posturePing: { enabled: true, times: ['13:15', '17:05'] }
  });

  assert.equal(payloads.length, 4);
  assert.deepEqual(payloads.map((item) => item.id), [101, 102, 201, 202]);
  assert.deepEqual(
    payloads.map((item) => [item.schedule.on.hour, item.schedule.on.minute]),
    [
      [7, 30],
      [21, 45],
      [13, 15],
      [17, 5]
    ]
  );
  assert.deepEqual(payloads.map((item) => item.extra.tab), ['height', 'today', 'today', 'today']);
  assert.deepEqual(payloads.map((item) => item.title), [
    'Утренний замер роста',
    'Вечерняя разгрузка спины',
    'Проверка осанки и челюсти',
    'Проверка осанки и челюсти'
  ]);
  assert.equal(payloads[0].body, 'Замерь рост у стены сразу после сна и запиши в SpineUp');
  assert.equal(payloads[1].body, 'Пора пройти комплекс декомпрессии и расслабить спину перед сном');
  assert.equal(payloads[2].body, 'Расправь плечи, убери шею от экрана, расслабь челюсть');
  assert.ok(payloads.every((item) => item.schedule.allowWhileIdle === true));
  assert.ok(payloads.every((item) => item.channelId === notifications.REMINDER_CHANNEL_ID));

  // Частичное включение: только дневные пинги
  const onlyPings = notifications.buildReminderPayloads({
    morningHeight: { enabled: false, time: '08:00' },
    eveningWorkout: { enabled: false, time: '21:00' },
    posturePing: { enabled: true, times: ['13:00', '17:00'] }
  });
  assert.deepEqual(onlyPings.map((item) => item.id), [201, 202]);
});

// Мок window.Capacitor.Plugins.LocalNotifications: без Android-устройства проверяем
// порядок вызовов плагина (отмена старого пула → планирование нового).
function installFakeCapacitor(overrides = {}) {
  const calls = { canceled: [], scheduled: [], channels: [], permissionsRequested: 0 };

  const plugin = {
    createChannel: async (channel) => {
      calls.channels.push(channel);
    },
    cancel: async ({ notifications: list }) => {
      calls.canceled.push(...list.map((item) => item.id));
    },
    schedule: async ({ notifications: list }) => {
      calls.scheduled.push(...list);
    },
    checkPermissions: async () => ({ display: 'granted' }),
    requestPermissions: async () => {
      calls.permissionsRequested += 1;
      return { display: 'granted' };
    },
    addListener: () => ({ remove() {} }),
    ...overrides
  };

  globalThis.window = {
    Capacitor: { isNativePlatform: () => true, Plugins: { LocalNotifications: plugin } }
  };

  return calls;
}

testAsync('syncReminders: отменяет пул 101/102/201/202 и планирует включённые', async () => {
  const calls = installFakeCapacitor();
  assert.equal(notifications.isNotificationsSupported(), true);

  const result = await notifications.syncReminders({
    morningHeight: { enabled: true, time: '08:00' },
    eveningWorkout: { enabled: false, time: '21:00' },
    posturePing: { enabled: true, times: ['13:00', '17:00'] }
  });

  assert.deepEqual(result, { supported: true, scheduledIds: [101, 201, 202] });
  assert.deepEqual(calls.canceled, [101, 102, 201, 202]);
  assert.equal(calls.channels[0].id, notifications.REMINDER_CHANNEL_ID);
  assert.equal(calls.channels[0].importance, 4);
  assert.equal(calls.channels[0].vibration, true);
  assert.deepEqual(
    calls.scheduled.map((item) => item.id),
    [101, 201, 202]
  );
  assert.deepEqual(calls.scheduled[1].schedule.on, { hour: 13, minute: 0 });

  // Всё выключено → только отмена, ничего не планируем
  calls.scheduled.length = 0;
  const empty = await notifications.syncReminders(storage.DEFAULT_REMINDERS);
  assert.deepEqual(empty.scheduledIds, []);
  assert.equal(calls.scheduled.length, 0);

  delete globalThis.window;
});

testAsync('syncReminders без Capacitor — безопасный no-op', async () => {
  delete globalThis.window;

  assert.equal(notifications.isNotificationsSupported(), false);
  assert.deepEqual(await notifications.syncReminders(storage.DEFAULT_REMINDERS), {
    supported: false,
    scheduledIds: []
  });
  assert.equal(await notifications.requestNotificationPermission(), 'unsupported');
  assert.equal(await notifications.sendTestNotification(), false);

  // Обычный браузер: window есть, но нативного плагина нет
  globalThis.window = {};
  assert.deepEqual(await notifications.syncReminders(storage.DEFAULT_REMINDERS), {
    supported: false,
    scheduledIds: []
  });
  delete globalThis.window;
});

testAsync('sendTestNotification планирует уведомление через 3 секунды', async () => {
  const calls = installFakeCapacitor();

  const sent = await notifications.sendTestNotification();
  assert.equal(sent, true);

  const testNotification = calls.scheduled.find(
    (item) => item.id === notifications.TEST_NOTIFICATION_ID
  );
  assert.ok(testNotification, 'тестовое уведомление должно быть запланировано');

  const delay = testNotification.schedule.at.getTime() - Date.now();
  assert.ok(delay > 2000 && delay <= 3200, `задержка ${delay} мс`);

  delete globalThis.window;
});

testAsync('requestNotificationPermission: отказ пользователя → denied', async () => {
  installFakeCapacitor({
    checkPermissions: async () => ({ display: 'prompt' }),
    requestPermissions: async () => ({ display: 'denied' })
  });

  assert.equal(await notifications.requestNotificationPermission(), 'denied');
  assert.equal(await notifications.checkNotificationPermission(), 'prompt');

  delete globalThis.window;
});

testAsync('setupNotificationTapHandler открывает вкладку из extra.tab', async () => {
  let listener = null;
  installFakeCapacitor({
    addListener: (eventName, callback) => {
      listener = { eventName, callback };
      return { remove() {} };
    }
  });

  const opened = [];
  const stop = notifications.setupNotificationTapHandler((tab) => opened.push(tab));

  assert.equal(listener.eventName, 'localNotificationActionPerformed');
  listener.callback({ notification: { extra: { tab: 'height' } } });
  listener.callback({ extra: { tab: 'today' } });
  listener.callback({ notification: { extra: {} } });

  assert.deepEqual(opened, ['height', 'today']);
  assert.equal(typeof stop, 'function');

  delete globalThis.window;
});

// ---------- итоги ----------

for (const { name, fn } of asyncTests) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, error: err });
  }
}

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  ok  ${result.name}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${result.name}`);
    console.error(`      ${result.error?.message ?? result.error}`);
  }
}

console.log(`\n${results.length - failed}/${results.length} тестов пройдено`);
if (failed > 0) process.exit(1);

