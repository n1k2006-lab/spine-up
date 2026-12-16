// Режим пошаговой авто-тренировки «Пройти весь комплекс».
//
// Модуль не трогает DOM: он строит очередь подходов и ведёт фазы
// PREP → WORK → REST → DONE, а интерфейс рисует js/app.js по событиям.
// Логика зачёта подходов идёт через storage.js, звук/вибрация — через native.js,
// поэтому модуль одинаково работает и в APK, и в браузере.

import { ensureDayData, getDayExercise, saveState } from './storage.js';
import { hapticImpact, hapticNotification, requestWakeLock, releaseWakeLock } from './native.js';
import { playBeep, unlockAudio } from './audio.js';

export const WORKOUT_PHASES = {
  PREP: 'PREP',
  WORK: 'WORK',
  REST: 'REST',
  DONE: 'DONE'
};

/**
 * Строит очередь подходов: по одному элементу на каждый оставшийся подход.
 * Выполненные упражнения (done === true или sets >= targetSets) пропускаются.
 *
 * mode:
 *  - 'circuit' (по умолчанию) — кругами: 1-е подходы всех упражнений, потом 2-е и т.д.;
 *  - 'sets' — последовательно: все оставшиеся подходы одного упражнения подряд.
 *
 * В каждом элементе есть round (номер круга) и totalRounds (сколько всего кругов),
 * чтобы экран тренировки мог показать «Круг 2 из 3».
 */
export function buildWorkoutItems(state, dateKey, exerciseList, { mode = 'circuit' } = {}) {
  const list = Array.isArray(exerciseList) ? exerciseList : [];

  // Сначала отбираем упражнения с оставшимися подходами.
  const pending = [];

  for (const exercise of list) {
    const entry = getDayExercise(state, dateKey, exercise.id);
    const doneSets = Math.max(0, Math.min(Number(entry.sets) || 0, exercise.targetSets));

    if (entry.done || doneSets >= exercise.targetSets) continue;

    pending.push({
      exercise,
      amount: Number(entry.amount) || exercise.defaultAmount,
      doneSets,
      targetSets: exercise.targetSets
    });
  }

  if (pending.length === 0) return [];

  const items = [];

  if (mode === 'sets') {
    for (const row of pending) {
      for (let setNum = row.doneSets + 1; setNum <= row.targetSets; setNum += 1) {
        items.push({
          exerciseId: row.exercise.id,
          exercise: row.exercise,
          amount: row.amount,
          setNumber: setNum,
          totalSets: row.targetSets,
          round: setNum,
          totalRounds: row.targetSets
        });
      }
    }

    return items;
  }

  // Круговой режим: максимум подходов среди незакрытых упражнений = число кругов.
  const maxSets = pending.reduce((max, row) => Math.max(max, row.targetSets), 0);

  for (let setNum = 1; setNum <= maxSets; setNum += 1) {
    for (const row of pending) {
      if (setNum <= row.doneSets || setNum > row.targetSets) continue;

      items.push({
        exerciseId: row.exercise.id,
        exercise: row.exercise,
        amount: row.amount,
        setNumber: setNum,
        totalSets: row.targetSets,
        round: setNum,
        totalRounds: maxSets
      });
    }
  }

  return items;
}

function isTimeItem(item) {
  return item?.exercise?.metricType === 'time';
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export class WorkoutSession {
  constructor({
    state,
    dateKey,
    items,
    prepSeconds = 5,
    restSeconds = 25,
    getSettings,
    onPhaseChange,
    onTick,
    onFinish
  }) {
    this.state = state;
    this.dateKey = dateKey;
    this.items = Array.isArray(items) ? items.slice() : [];
    this.prepSeconds = Math.max(0, Math.round(prepSeconds));
    this.restSeconds = Math.max(0, Math.round(restSeconds));

    this.getSettings = typeof getSettings === 'function' ? getSettings : () => ({});
    this.onPhaseChange = onPhaseChange;
    this.onTick = onTick;
    this.onFinish = onFinish;

    this.index = 0;
    this.running = false;
    this.finished = false;
    this.intervalId = null;
    this.endTimestamp = null;
    this.workStartTimestamp = null;
    this.lastCountdownSecond = null;

    this.remainingMs = 0;
    this.totalMs = 0;
    this.elapsedMs = 0;
    this.stats = { sets: 0, seconds: 0, reps: 0 };

    if (this.items.length === 0) {
      this.phase = WORKOUT_PHASES.DONE;
      this.finished = true;
    } else {
      this.phase = WORKOUT_PHASES.PREP;
      this.totalMs = this.prepSeconds * 1000;
      this.remainingMs = this.totalMs;
    }
  }

  // ---------- геттеры состояния ----------

  get currentItem() {
    return this.items[this.index] ?? null;
  }

  get nextItem() {
    // В фазе REST index уже сдвинут на следующий подход, поэтому «далее» = items[index].
    if (this.phase === WORKOUT_PHASES.REST) return this.items[this.index] ?? null;
    return this.items[this.index + 1] ?? null;
  }

  get isActive() {
    return !this.finished && this.items.length > 0;
  }

  getView() {
    const item = this.currentItem;
    const next = this.nextItem;
    const isCountdown =
      this.phase === WORKOUT_PHASES.PREP ||
      this.phase === WORKOUT_PHASES.REST ||
      (this.phase === WORKOUT_PHASES.WORK && isTimeItem(item));

    return {
      phase: this.phase,
      running: this.running,
      finished: this.finished,
      item: item ? this.describeItem(item) : null,
      nextItem: next ? this.describeItem(next) : null,
      remainingSeconds: Math.ceil(this.remainingMs / 1000),
      totalSeconds: Math.round(this.totalMs / 1000),
      elapsedSeconds: Math.floor(this.elapsedMs / 1000),
      progressRatio: isCountdown && this.totalMs > 0 ? clamp(1 - this.remainingMs / this.totalMs, 0, 1) : 0,
      stats: { ...this.stats },
      position: { current: Math.min(this.index + 1, this.items.length), total: this.items.length }
    };
  }

  describeItem(item) {
    return {
      exerciseId: item.exerciseId,
      title: item.exercise.title,
      image: item.exercise.image,
      // GIF-анимация техники; для своих упражнений её нет — падаем на статичное превью.
      animation: item.exercise.animation || item.exercise.image,
      steps: Array.isArray(item.exercise.steps) ? item.exercise.steps : [],
      tip: item.exercise.tip || '',
      category: item.exercise.category,
      categoryType: item.exercise.categoryType,
      metricType: item.exercise.metricType,
      unit: item.exercise.unit,
      amount: item.amount,
      setNumber: item.setNumber,
      totalSets: item.totalSets,
      round: item.round ?? item.setNumber,
      totalRounds: item.totalRounds ?? item.totalSets
    };
  }

  // ---------- управление сессией ----------

  start() {
    if (this.finished || this.running) return;
    if (this.items.length === 0) return;

    // Общий AudioContext из js/audio.js: разблокируем по действию пользователя.
    unlockAudio();
    this.running = true;
    void requestWakeLock();
    this.armPhaseTimer();
    this.emitPhase();
    this.emitTick();
  }

  pause() {
    if (!this.running) return;

    if (this.isCountdownPhase()) {
      this.remainingMs = Math.max(0, this.endTimestamp - Date.now());
    } else if (this.phase === WORKOUT_PHASES.WORK) {
      this.elapsedMs = Math.max(0, Date.now() - this.workStartTimestamp);
    }

    this.running = false;
    this.clearTicker();
    void releaseWakeLock();
    this.emitTick();
  }

  resume() {
    if (this.finished || this.running) return;
    this.running = true;
    void requestWakeLock();
    this.armPhaseTimer();
    this.emitTick();
  }

  toggle() {
    if (this.running) this.pause();
    else this.resume();
  }

  /** «Пропустить подход»: PREP → сразу работа, WORK → без зачёта, REST → сразу к следующему. */
  skip() {
    if (this.finished) return;

    if (this.phase === WORKOUT_PHASES.PREP) {
      this.beginWork();
      return;
    }

    if (this.phase === WORKOUT_PHASES.WORK) {
      this.completeWork({ log: false });
      return;
    }

    if (this.phase === WORKOUT_PHASES.REST) {
      this.startPrep();
    }
  }

  /** Кнопка «Готово — к отдыху» для упражнений на повторения. */
  completeWork(options = {}) {
    if (this.finished || this.phase !== WORKOUT_PHASES.WORK) return;
    this.finishWork({ log: options.log !== false });
  }

  extendRest(seconds = 15) {
    if (this.phase !== WORKOUT_PHASES.REST) return;
    const delta = Math.max(0, Number(seconds) || 0) * 1000;
    if (delta === 0) return;

    this.remainingMs += delta;
    this.totalMs += delta;
    if (this.running) this.endTimestamp += delta;
    this.emitTick();
  }

  /** Закрытие без итогового экрана: просто останавливаем таймеры и отпускаем wake lock. */
  cancel() {
    this.running = false;
    this.finished = true;
    this.clearTicker();
    void releaseWakeLock();
  }

  // ---------- внутренняя механика фаз ----------

  isCountdownPhase() {
    return (
      this.phase === WORKOUT_PHASES.PREP ||
      this.phase === WORKOUT_PHASES.REST ||
      (this.phase === WORKOUT_PHASES.WORK && isTimeItem(this.currentItem))
    );
  }

  armPhaseTimer() {
    this.clearTicker();
    if (!this.running) return;

    if (this.isCountdownPhase()) {
      this.endTimestamp = Date.now() + this.remainingMs;
    } else {
      this.workStartTimestamp = Date.now() - this.elapsedMs;
    }

    this.intervalId = setInterval(() => this.handleTick(), 100);
  }

  clearTicker() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  handleTick() {
    if (!this.running || this.finished) return;

    const isTimedWork = this.phase === WORKOUT_PHASES.WORK && isTimeItem(this.currentItem);

    if (this.phase === WORKOUT_PHASES.WORK && !isTimedWork) {
      // Упражнение на повторения: показываем прошедшее время, ждём кнопку «Готово».
      this.elapsedMs = Math.max(0, Date.now() - this.workStartTimestamp);
      this.emitTick();
      return;
    }

    this.remainingMs = Math.max(0, this.endTimestamp - Date.now());
    const second = Math.ceil(this.remainingMs / 1000);

    if (second > 0 && second <= 3 && this.lastCountdownSecond !== second) {
      this.lastCountdownSecond = second;

      // Отдых — тихий тик, чтобы услышать старт следующего подхода не глядя в экран.
      if (this.phase === WORKOUT_PHASES.REST) {
        playBeep(520, 0.06, 0.08, this.isSoundEnabled());
      } else {
        playBeep(660, 0.08, 0.12, this.isSoundEnabled());
      }

      hapticImpact('LIGHT', { enabled: this.isVibrationEnabled() });
    }

    this.emitTick();

    if (this.remainingMs > 0) return;

    if (this.phase === WORKOUT_PHASES.PREP) {
      this.beginWork();
    } else if (this.phase === WORKOUT_PHASES.WORK) {
      this.finishWork({ log: true });
    } else if (this.phase === WORKOUT_PHASES.REST) {
      this.startPrep();
    }
  }

  startPrep() {
    this.lastCountdownSecond = null;
    this.phase = WORKOUT_PHASES.PREP;
    this.totalMs = this.prepSeconds * 1000;
    this.remainingMs = this.totalMs;
    this.elapsedMs = 0;

    if (this.totalMs <= 0) {
      this.beginWork();
      return;
    }

    this.armPhaseTimer();
    this.emitPhase();
  }

  beginWork() {
    const item = this.currentItem;
    if (!item) {
      this.finish();
      return;
    }

    this.lastCountdownSecond = null;
    this.phase = WORKOUT_PHASES.WORK;
    this.elapsedMs = 0;
    this.workStartTimestamp = Date.now();

    if (isTimeItem(item)) {
      this.totalMs = Math.max(1, Math.round(item.amount)) * 1000;
      this.remainingMs = this.totalMs;
    } else {
      this.totalMs = 0;
      this.remainingMs = 0;
    }

    playBeep(880, 0.14, 0.2, this.isSoundEnabled());
    this.armPhaseTimer();
    this.emitPhase();
  }

  finishWork({ log = true } = {}) {
    const item = this.currentItem;

    if (log) this.logCurrentSet();

    if (log && item) {
      if (isTimeItem(item)) {
        hapticNotification('SUCCESS', { enabled: this.isVibrationEnabled() });
        playBeep(880, 0.16, 0.25, this.isSoundEnabled());
        setTimeout(() => playBeep(1318, 0.3, 0.25, this.isSoundEnabled()), 180);
      } else {
        hapticImpact('MEDIUM', { enabled: this.isVibrationEnabled() });
        playBeep(880, 0.12, 0.2, this.isSoundEnabled());
      }
    }

    this.index += 1;

    if (this.index >= this.items.length) {
      this.finish();
      return;
    }

    this.startRest();
  }

  startRest() {
    this.lastCountdownSecond = null;
    this.phase = WORKOUT_PHASES.REST;
    this.totalMs = this.restSeconds * 1000;
    this.remainingMs = this.totalMs;
    this.elapsedMs = 0;

    if (this.totalMs <= 0) {
      this.startPrep();
      return;
    }

    this.armPhaseTimer();
    this.emitPhase();
  }

  finish() {
    this.clearTicker();
    this.running = false;
    this.finished = true;
    this.phase = WORKOUT_PHASES.DONE;
    this.remainingMs = 0;
    this.totalMs = 0;
    void releaseWakeLock();

    if (this.isSoundEnabled()) {
      playBeep(880, 0.16, 0.25, true);
      setTimeout(() => playBeep(1318, 0.3, 0.25, true), 180);
    }
    hapticNotification('SUCCESS', { enabled: this.isVibrationEnabled() });

    this.emitPhase();
    if (this.onFinish) this.onFinish({ ...this.stats });
  }

  logCurrentSet() {
    const item = this.currentItem;
    if (!item) return null;

    const day = ensureDayData(this.state, this.dateKey);
    const entry = day.exercises[item.exerciseId];
    if (!entry) return null;

    entry.sets = Math.min(20, (Number(entry.sets) || 0) + 1);
    if (isTimeItem(item)) entry.amount = item.amount;
    if (entry.sets >= item.exercise.targetSets) entry.done = true;

    saveState(this.state);

    this.stats.sets += 1;
    if (isTimeItem(item)) this.stats.seconds += item.amount;
    else this.stats.reps += item.amount;

    return entry;
  }

  // ---------- звук и вибрация из настроек ----------

  isVibrationEnabled() {
    const settings = this.getSettings() ?? {};
    return settings.vibrate !== false;
  }

  isSoundEnabled() {
    const settings = this.getSettings() ?? {};
    return settings.sound !== false;
  }

  // ---------- события ----------

  emitPhase() {
    if (this.onPhaseChange) this.onPhaseChange(this.getView());
  }

  emitTick() {
    if (this.onTick) this.onTick(this.getView());
  }
}

