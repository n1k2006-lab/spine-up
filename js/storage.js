import {
  DAILY_HABITS,
  MAX_EXERCISE_AMOUNT,
  MAX_TARGET_SETS,
  buildCustomExercise,
  findBaseExercise,
  getActiveExercises,
  getAllExercises
} from './exercises.js';

const STORAGE_KEY = 'spineup_data_v1';

export function getTodayKey() {
  return formatDateKey(new Date());
}

export function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftDateKey(dateKey, deltaDays) {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

export function formatDateRu(dateKey) {
  const today = getTodayKey();
  const yesterday = shiftDateKey(today, -1);
  const dt = parseDateKey(dateKey);

  const formatted = dt.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
    weekday: 'short'
  });

  if (dateKey === today) return `Сегодня, ${formatted}`;
  if (dateKey === yesterday) return `Вчера, ${formatted}`;
  return formatted;
}

export function formatShortDate(dateKey) {
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

const PROFILE_VALUES = ['all', 'morning', 'evening'];
const PREP_SECONDS_VALUES = [3, 5, 10];
const REST_SECONDS_VALUES = [15, 25, 30, 45];
// Порядок подходов в авто-тренировке: circuit — по кругам, sets — по упражнениям.
const WORKOUT_ORDER_VALUES = ['circuit', 'sets'];
const REMINDER_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const POSTURE_PING_SLOTS = 2;

// Дефолты локальных напоминаний (Android, офлайн). Настройки хранятся вместе с
// остальными settings, поэтому переезжают в JSON-бэкапе и не требуют сервера.
export const DEFAULT_REMINDERS = {
  morningHeight: { enabled: false, time: '08:00' },
  eveningWorkout: { enabled: false, time: '21:00' },
  posturePing: { enabled: false, times: ['13:00', '17:00'] }
};

// Валидация формата времени ЧЧ:ММ (24 часа, ведущие нули).
export function isValidReminderTime(value) {
  return typeof value === 'string' && REMINDER_TIME_PATTERN.test(value);
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// Приводит settings.reminders к актуальной схеме: старые бэкапы без напоминаний
// получают дефолты, а мусор вместо времени откатывается к '08:00' / '21:00' / '13:00, 17:00'.
export function normalizeReminders(raw) {
  const source = asObject(raw);
  const morning = asObject(source.morningHeight);
  const evening = asObject(source.eveningWorkout);
  const posture = asObject(source.posturePing);

  const rawTimes = Array.isArray(posture.times) ? posture.times.filter(isValidReminderTime) : [];
  const uniqueTimes = [...new Set(rawTimes)].slice(0, POSTURE_PING_SLOTS);
  const times = DEFAULT_REMINDERS.posturePing.times.map(
    (fallback, index) => uniqueTimes[index] ?? fallback
  );

  return {
    morningHeight: {
      enabled: morning.enabled === true,
      time: isValidReminderTime(morning.time) ? morning.time : DEFAULT_REMINDERS.morningHeight.time
    },
    eveningWorkout: {
      enabled: evening.enabled === true,
      time: isValidReminderTime(evening.time) ? evening.time : DEFAULT_REMINDERS.eveningWorkout.time
    },
    posturePing: {
      enabled: posture.enabled === true,
      times
    }
  };
}

// Приводит settings к актуальной схеме. Старые бэкапы (без новых полей)
// получают значения по умолчанию, некорректные значения — тоже.
export function normalizeSettings(raw) {
  const prep = Number(raw?.prepSeconds);
  const rest = Number(raw?.restSeconds);

  return {
    sound: raw?.sound ?? true,
    vibrate: raw?.vibrate ?? true,
    profile: PROFILE_VALUES.includes(raw?.profile) ? raw.profile : 'all',
    includeExtraBlock: typeof raw?.includeExtraBlock === 'boolean' ? raw.includeExtraBlock : true,
    // Старые бэкапы без поля получают круговой порядок — он безопаснее для спины.
    workoutOrder: WORKOUT_ORDER_VALUES.includes(raw?.workoutOrder) ? raw.workoutOrder : 'circuit',
    prepSeconds: PREP_SECONDS_VALUES.includes(prep) ? prep : 5,
    restSeconds: REST_SECONDS_VALUES.includes(rest) ? rest : 25,
    reminders: normalizeReminders(raw?.reminders)
  };
}

function createDefaultState() {
  return {
    version: 1,
    settings: normalizeSettings(null),
    days: {},
    heights: {},
    exerciseOverrides: {},
    customExercises: [],
    progressionDismissed: {}
  };
}

// ---------- нормализация новых полей состояния ----------

function toBoundedInt(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Math.round(num)));
}

// { [exId]: { targetSets, defaultAmount } } — переопределение цели любого упражнения.
export function normalizeExerciseOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

  for (const [exId, value] of Object.entries(raw)) {
    if (typeof exId !== 'string' || !exId) continue;
    if (!value || typeof value !== 'object') continue;

    const override = {};
    const sets = toBoundedInt(value.targetSets, 1, MAX_TARGET_SETS);
    const amount = toBoundedInt(value.defaultAmount, 1, MAX_EXERCISE_AMOUNT);
    if (sets !== null) override.targetSets = sets;
    if (amount !== null) override.defaultAmount = amount;
    if (Object.keys(override).length > 0) out[exId] = override;
  }

  return out;
}

// Свои упражнения в схеме базовых: id custom_<timestamp>, isCustom: true.
export function normalizeCustomExercises(raw) {
  if (!Array.isArray(raw)) return [];

  const seen = new Set();
  const out = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id !== 'string' || !item.id.startsWith('custom_')) continue;
    if (seen.has(item.id)) continue;

    seen.add(item.id);
    out.push(buildCustomExercise(item));
  }

  return out;
}

// { [exId]: 'YYYY-MM-DD' } — когда предложение прогрессии было принято / отложено.
export function normalizeProgressionDismissed(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

  for (const [exId, dateKey] of Object.entries(raw)) {
    if (typeof exId !== 'string' || !exId) continue;
    if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    out[exId] = dateKey;
  }

  return out;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      settings: normalizeSettings(parsed?.settings),
      days: parsed?.days && typeof parsed.days === 'object' ? parsed.days : {},
      heights: parsed?.heights && typeof parsed.heights === 'object' ? parsed.heights : {},
      exerciseOverrides: normalizeExerciseOverrides(parsed?.exerciseOverrides),
      customExercises: normalizeCustomExercises(parsed?.customExercises),
      progressionDismissed: normalizeProgressionDismissed(parsed?.progressionDismissed)
    };
  } catch (err) {
    console.error('Ошибка чтения localStorage:', err);
    return createDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Ошибка сохранения localStorage:', err);
  }
}

// ---------- единый селектор упражнений ----------

// Все упражнения (базовые + свои) с актуальными целями.
export function getAllExerciseDefs(state) {
  return getAllExercises({
    exerciseOverrides: state?.exerciseOverrides,
    customExercises: state?.customExercises
  });
}

// Эффективный список для активного профиля: учитывает profile, includeExtraBlock,
// exerciseOverrides и customExercises.
export function getEffectiveExerciseList(state, { profile, includeExtraBlock } = {}) {
  return getActiveExercises({
    profile: profile ?? state?.settings?.profile ?? 'all',
    includeExtraBlock: includeExtraBlock ?? state?.settings?.includeExtraBlock ?? true,
    exerciseOverrides: state?.exerciseOverrides,
    customExercises: state?.customExercises
  });
}

export function findExerciseDef(state, exId) {
  return getAllExerciseDefs(state).find((exercise) => exercise.id === exId) ?? null;
}

// Базовое (заводское) значение цели без переопределений.
export function getBaseExerciseDef(state, exId) {
  return findBaseExercise(exId, state?.customExercises ?? []);
}

export function ensureDayData(state, dateKey) {
  if (!state.days[dateKey]) {
    state.days[dateKey] = { exercises: {}, habits: {} };
  }
  const day = state.days[dateKey];
  if (!day.exercises) day.exercises = {};
  if (!day.habits) day.habits = {};

  for (const ex of getAllExerciseDefs(state)) {
    if (!day.exercises[ex.id]) {
      day.exercises[ex.id] = {
        sets: 0,
        amount: ex.defaultAmount,
        done: false
      };
    }
  }

  for (const habit of DAILY_HABITS) {
    if (typeof day.habits[habit.id] !== 'boolean') {
      day.habits[habit.id] = false;
    }
  }

  return day;
}

export function getDayExercise(state, dateKey, exId) {
  const existing = state.days?.[dateKey]?.exercises?.[exId];
  if (existing) return existing;

  const ex = findExerciseDef(state, exId);
  return {
    sets: 0,
    amount: ex ? ex.defaultAmount : 30,
    done: false
  };
}

export function getDayCompletion(state, dateKey, exerciseList = null) {
  const list =
    Array.isArray(exerciseList) && exerciseList.length > 0
      ? exerciseList
      : getHistoryExerciseList(state, dateKey);
  const totalCount = list.length;
  let completedCount = 0;
  let totalSets = 0;
  let totalSeconds = 0;
  let totalReps = 0;

  for (const ex of list) {
    const entry = getDayExercise(state, dateKey, ex.id);
    if (entry.done) completedCount += 1;
    const sets = Number(entry.sets) || 0;
    const amount = Number(entry.amount) || 0;
    totalSets += sets;
    if (ex.metricType === 'time') {
      totalSeconds += sets * amount;
    } else {
      totalReps += sets * amount;
    }
  }

  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Активность считаем по ВСЕМ упражнениям, у которых есть прогресс:
  // иначе переключение профиля «Утро/Вечер» ломало бы стрики и историю.
  const hasActivity = dayHasActivity(state, dateKey) || completedCount > 0 || totalSets > 0;

  return {
    completedCount,
    totalCount,
    percent,
    totalSets,
    totalSeconds,
    totalReps,
    hasActivity,
    isFull: totalCount > 0 && completedCount === totalCount
  };
}

// Список для истории/стриков: базовые упражнения + те свои, что уже были в этом дне.
// Так добавление нового своего упражнения не «портит» прошлые 100%-дни.
//
// Если доп-блок (шея и челюсть) выключен в настройках, он не попадает в знаменатель —
// но только при условии, что по нему в этот день нет записанного прогресса. Иначе
// проценты на вкладке «Сегодня» и в «Истории» расходились бы.
function getHistoryExerciseList(state, dateKey) {
  const dayEntries = state?.days?.[dateKey]?.exercises ?? {};
  const includeExtraBlock = state?.settings?.includeExtraBlock !== false;

  return getAllExerciseDefs(state).filter((exercise) => {
    const hasDayEntry = Object.prototype.hasOwnProperty.call(dayEntries, exercise.id);

    if (exercise.isCustom && !hasDayEntry) return false;
    if (!includeExtraBlock && exercise.isExtraBlock && !hasEntryProgress(dayEntries[exercise.id])) {
      return false;
    }

    return true;
  });
}

// Есть ли в записи дня хоть один засчитанный подход.
function hasEntryProgress(entry) {
  if (!entry) return false;
  return Boolean(entry.done) || (Number(entry.sets) || 0) > 0;
}

// Есть ли в дне хоть какой-то прогресс. Смотрим сырые записи дня, поэтому
// удаление своего упражнения не стирает уже наработанную историю и стрик.
export function dayHasActivity(state, dateKey) {
  const entries = state?.days?.[dateKey]?.exercises;
  if (!entries || typeof entries !== 'object') return false;

  return Object.values(entries).some(
    (entry) => Boolean(entry?.done) || (Number(entry?.sets) || 0) > 0
  );
}

// ---------- цели, свои упражнения ----------

// Переопределение цели упражнения. Если значения совпали с заводскими —
// запись удаляется, чтобы состояние не «пухло» лишними оверрайдами.
export function setExerciseOverride(state, exId, { targetSets, defaultAmount } = {}) {
  const exercise = findExerciseDef(state, exId);
  if (!exercise) return false;

  if (!state.exerciseOverrides) state.exerciseOverrides = {};

  const base = getBaseExerciseDef(state, exId);
  const next = { ...(state.exerciseOverrides[exId] ?? {}) };

  const sets = toBoundedInt(targetSets, 1, MAX_TARGET_SETS);
  const amount = toBoundedInt(defaultAmount, 1, MAX_EXERCISE_AMOUNT);

  if (sets !== null) next.targetSets = sets;
  else delete next.targetSets;

  if (amount !== null) next.defaultAmount = amount;
  else delete next.defaultAmount;

  const matchesBase =
    (next.targetSets === undefined || !base || next.targetSets === base.targetSets) &&
    (next.defaultAmount === undefined || !base || next.defaultAmount === base.defaultAmount);

  if (matchesBase || Object.keys(next).length === 0) {
    delete state.exerciseOverrides[exId];
  } else {
    state.exerciseOverrides[exId] = next;
  }

  saveState(state);
  return !matchesBase;
}

export function resetExerciseOverride(state, exId) {
  if (!state.exerciseOverrides?.[exId]) return false;
  delete state.exerciseOverrides[exId];
  saveState(state);
  return true;
}

function createCustomId(state) {
  const existing = new Set((state.customExercises ?? []).map((exercise) => exercise.id));
  let id = `custom_${Date.now()}`;
  let suffix = 1;
  while (existing.has(id)) {
    id = `custom_${Date.now()}_${suffix}`;
    suffix += 1;
  }
  return id;
}

// Добавляет своё упражнение. Схема идентична базовым (id: custom_<timestamp>).
export function addCustomExercise(state, input = {}) {
  if (!Array.isArray(state.customExercises)) state.customExercises = [];

  const exercise = buildCustomExercise({ ...input, id: createCustomId(state) });
  state.customExercises = [...state.customExercises, exercise];

  saveState(state);
  return exercise;
}

// Удаляет своё упражнение вместе с его настройками, но НЕ трогает state.days —
// поэтому прошлая история подходов и стрики остаются на месте.
export function deleteCustomExercise(state, exId) {
  const list = Array.isArray(state.customExercises) ? state.customExercises : [];
  if (!list.some((exercise) => exercise.id === exId)) return false;

  state.customExercises = list.filter((exercise) => exercise.id !== exId);
  if (state.exerciseOverrides) delete state.exerciseOverrides[exId];
  if (state.progressionDismissed) delete state.progressionDismissed[exId];

  saveState(state);
  return true;
}

export function calculateStreak(state) {
  const today = getTodayKey();
  const todayStats = getDayCompletion(state, today);

  let cursor = todayStats.hasActivity ? today : shiftDateKey(today, -1);
  let streak = 0;

  for (let i = 0; i < 365; i += 1) {
    const stats = getDayCompletion(state, cursor);
    if (!stats.hasActivity) break;
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  return streak;
}

export function getLast30DaysStats(state) {
  const today = getTodayKey();
  let activeDays = 0;
  let perfectDays = 0;
  let totalSets30 = 0;
  const daysList = [];

  for (let i = 29; i >= 0; i -= 1) {
    const key = shiftDateKey(today, -i);
    const stats = getDayCompletion(state, key);
    if (stats.hasActivity) activeDays += 1;
    if (stats.isFull) perfectDays += 1;
    totalSets30 += stats.totalSets;
    daysList.push({ dateKey: key, ...stats });
  }

  return {
    activeDays,
    perfectDays,
    totalSets30,
    daysList
  };
}

export function saveHeightEntry(state, dateKey, { morning, evening, note }) {
  const mVal = morning !== '' && morning !== null ? Number(morning) : null;
  const eVal = evening !== '' && evening !== null ? Number(evening) : null;

  if (mVal === null && eVal === null) return false;

  state.heights[dateKey] = {
    morning: Number.isFinite(mVal) ? mVal : null,
    evening: Number.isFinite(eVal) ? eVal : null,
    note: (note || '').trim(),
    updatedAt: new Date().toISOString()
  };

  saveState(state);
  return true;
}

export function deleteHeightEntry(state, dateKey) {
  if (state.heights[dateKey]) {
    delete state.heights[dateKey];
    saveState(state);
  }
}

export function resetDay(state, dateKey) {
  if (state.days[dateKey]) {
    delete state.days[dateKey];
    saveState(state);
  }
}

export function clearAllData() {
  const fresh = createDefaultState();
  saveState(fresh);
  return fresh;
}

export function exportBackupJson(state) {
  return JSON.stringify(state, null, 2);
}

export function parseImportJson(rawText) {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || typeof parsed.days !== 'object') {
    throw new Error('Неверный формат файла бэкапа SpineUp');
  }
  return {
    version: 1,
    settings: normalizeSettings(parsed?.settings),
    days: parsed.days || {},
    heights: parsed.heights && typeof parsed.heights === 'object' ? parsed.heights : {},
    // Старые бэкапы без новых полей получают пустые значения по умолчанию.
    exerciseOverrides: normalizeExerciseOverrides(parsed?.exerciseOverrides),
    customExercises: normalizeCustomExercises(parsed?.customExercises),
    progressionDismissed: normalizeProgressionDismissed(parsed?.progressionDismissed)
  };
}
