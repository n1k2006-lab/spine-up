import { EXERCISES, DAILY_HABITS } from './exercises.js';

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

function createDefaultState() {
  return {
    version: 1,
    settings: {
      sound: true,
      vibrate: true
    },
    days: {},
    heights: {}
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      settings: {
        sound: parsed?.settings?.sound ?? true,
        vibrate: parsed?.settings?.vibrate ?? true
      },
      days: parsed?.days && typeof parsed.days === 'object' ? parsed.days : {},
      heights: parsed?.heights && typeof parsed.heights === 'object' ? parsed.heights : {}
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

export function ensureDayData(state, dateKey) {
  if (!state.days[dateKey]) {
    state.days[dateKey] = { exercises: {}, habits: {} };
  }
  const day = state.days[dateKey];
  if (!day.exercises) day.exercises = {};
  if (!day.habits) day.habits = {};

  for (const ex of EXERCISES) {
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
  const ex = EXERCISES.find((item) => item.id === exId);
  const existing = state.days?.[dateKey]?.exercises?.[exId];
  if (existing) return existing;
  return {
    sets: 0,
    amount: ex ? ex.defaultAmount : 30,
    done: false
  };
}

export function getDayCompletion(state, dateKey) {
  const totalCount = EXERCISES.length;
  let completedCount = 0;
  let totalSets = 0;
  let totalSeconds = 0;
  let totalReps = 0;

  for (const ex of EXERCISES) {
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
  const hasActivity = completedCount > 0 || totalSets > 0;

  return {
    completedCount,
    totalCount,
    percent,
    totalSets,
    totalSeconds,
    totalReps,
    hasActivity,
    isFull: completedCount === totalCount
  };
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
    settings: {
      sound: parsed?.settings?.sound ?? true,
      vibrate: parsed?.settings?.vibrate ?? true
    },
    days: parsed.days || {},
    heights: parsed.heights || {}
  };
}
