// Мягкая автопрогрессия нагрузки.
//
// Правило: если упражнение закрыто (done === true и sets >= целевого числа подходов)
// в 3 последних активных тренировочных днях подряд, а предложение не принимали и
// не откладывали последние 3 дня, формируем предложение поднять цель на +5 сек
// (time) или +2 повт. (reps). Потолки — 180 сек / 50 повт.
//
// Модуль не трогает DOM и работает и в APK, и в браузере.

import {
  dayHasActivity,
  getDayExercise,
  getTodayKey,
  parseDateKey,
  saveState,
  setExerciseOverride,
  shiftDateKey
} from './storage.js';

export const PROGRESSION_STREAK_DAYS = 3;
export const PROGRESSION_COOLDOWN_DAYS = 3;
export const PROGRESSION_LOOKBACK_DAYS = 14;

export const PROGRESSION_RULES = {
  time: { step: 5, cap: 180 },
  reps: { step: 2, cap: 50 }
};

export function progressionRuleFor(metricType) {
  return PROGRESSION_RULES[metricType] ?? PROGRESSION_RULES.time;
}

// Разница в календарных днях (laterKey − earlierKey), без сдвигов часовых поясов.
export function daysBetweenKeys(earlierKey, laterKey) {
  if (!earlierKey || !laterKey) return Number.POSITIVE_INFINITY;
  const diff = parseDateKey(laterKey).getTime() - parseDateKey(earlierKey).getTime();
  return Math.round(diff / 86400000);
}

// Предложение отклонено / принято последние 3 дня?
export function isProgressionSnoozed(state, exId, todayKey = getTodayKey()) {
  const lastDateKey = state?.progressionDismissed?.[exId];
  if (!lastDateKey) return false;

  const diff = daysBetweenKeys(lastDateKey, todayKey);
  return diff >= 0 && diff < PROGRESSION_COOLDOWN_DAYS;
}

// Последние активные тренировочные дни (включая сегодня, если день уже начат).
export function getRecentTrainingDays(
  state,
  todayKey = getTodayKey(),
  count = PROGRESSION_STREAK_DAYS,
  lookback = PROGRESSION_LOOKBACK_DAYS
) {
  const keys = [];

  for (let i = 0; i < lookback && keys.length < count; i += 1) {
    const key = shiftDateKey(todayKey, -i);
    if (dayHasActivity(state, key)) keys.push(key);
  }

  return keys;
}

function isTargetMet(entry, targetSets) {
  return Boolean(entry?.done) && (Number(entry?.sets) || 0) >= targetSets;
}

/**
 * Возвращает до `limit` предложений по нагрузке для активного списка упражнений.
 * Предложения строятся только для сегодняшнего дня (история в прошлом не важна).
 */
export function getProgressionSuggestions(
  state,
  exerciseList,
  { todayKey = getTodayKey(), limit = 2 } = {}
) {
  const list = Array.isArray(exerciseList) ? exerciseList : [];
  if (list.length === 0 || limit <= 0) return [];

  const trainingDays = getRecentTrainingDays(state, todayKey);
  if (trainingDays.length < PROGRESSION_STREAK_DAYS) return [];

  const suggestions = [];

  for (const exercise of list) {
    if (!exercise?.id) continue;
    if (isProgressionSnoozed(state, exercise.id, todayKey)) continue;

    const rule = progressionRuleFor(exercise.metricType);
    const targetSets = Math.max(1, Number(exercise.targetSets) || 1);
    const targetAmount = Math.max(0, Number(exercise.defaultAmount) || 0);
    const todayEntry = getDayExercise(state, todayKey, exercise.id);
    const todayAmount = Math.max(0, Number(todayEntry?.amount) || 0);

    // Опираемся на актуальную цель, но не опускаем её ниже значения на сегодня.
    const currentAmount = Math.max(targetAmount, todayAmount);
    if (currentAmount <= 0 || currentAmount >= rule.cap) continue;

    const nextAmount = Math.min(rule.cap, currentAmount + rule.step);
    if (nextAmount <= currentAmount) continue;

    const metEveryDay = trainingDays.every((dateKey) =>
      isTargetMet(state?.days?.[dateKey]?.exercises?.[exercise.id], targetSets)
    );
    if (!metEveryDay) continue;

    suggestions.push({
      exerciseId: exercise.id,
      title: exercise.title,
      unit: exercise.unit,
      metricType: exercise.metricType,
      step: rule.step,
      cap: rule.cap,
      targetSets,
      currentAmount,
      nextAmount,
      days: PROGRESSION_STREAK_DAYS,
      dayKeys: [...trainingDays]
    });

    if (suggestions.length >= limit) break;
  }

  return suggestions;
}

// «Поднять»: пишем цель в exerciseOverrides и обновляем значение на сегодня,
// если подходов по упражнению ещё нет.
export function applyProgressionSuggestion(state, suggestion, { dateKey = getTodayKey() } = {}) {
  const exId = suggestion?.exerciseId;
  const nextAmount = Number(suggestion?.nextAmount);
  if (!exId || !Number.isFinite(nextAmount) || nextAmount <= 0) return false;

  setExerciseOverride(state, exId, { defaultAmount: nextAmount });

  if (!state.progressionDismissed) state.progressionDismissed = {};
  state.progressionDismissed[exId] = dateKey;

  const entry = state.days?.[dateKey]?.exercises?.[exId];
  if (entry && !entry.done && (Number(entry.sets) || 0) === 0) {
    entry.amount = Math.round(nextAmount);
  }

  saveState(state);
  return true;
}

// «Позже»: откладываем предложение на 3 дня.
export function dismissProgressionSuggestion(state, exId, dateKey = getTodayKey()) {
  if (!exId) return false;
  if (!state.progressionDismissed) state.progressionDismissed = {};

  state.progressionDismissed[exId] = dateKey;
  saveState(state);
  return true;
}
