// Режим пошаговой авто-тренировки «Пройти весь комплекс».
//
// Модуль не трогает DOM: он строит очередь подходов и ведёт фазы
// PREP → WORK → REST → DONE, а интерфейс рисует js/app.js по событиям.
// Логика зачёта подходов идёт через storage.js, звук/вибрация — через native.js,
// поэтому модуль одинаково работает и в APK, и в браузере.

import { ensureDayData, getDayExercise, saveState } from './storage.js';
import { hapticImpact, hapticNotification, requestWakeLock, releaseWakeLock } from './native.js';

export const WORKOUT_PHASES = {
  PREP: 'PREP',
  WORK: 'WORK',
  REST: 'REST',
  DONE: 'DONE'
};

/**
 * Строит очередь подходов: по одному элементу на каждый оставшийся подход.
 * Выполненные упражнения (done === true или sets >= targetSets) пропускаются.
 */
export function buildWorkoutItems(state, dateKey, exerciseList) {
  const items = [];
  const list = Array.isArray(exerciseList) ? exerciseList : [];

  for (const exercise of list) {
    const entry = getDayExercise(state, dateKey, exercise.id);
    const doneSets = Math.max(0, Math.min(Number(entry.sets) || 0, exercise.targetSets));

    if (entry.done || doneSets >= exercise.targetSets) continue;

    const remainingSets = exercise.targetSets - doneSets;
    for (let i = 0; i < remainingSets; i += 1) {
      items.push({
        exerciseId: exercise.id,
        exercise,
        amount: Number(entry.amount) || exercise.defaultAmount,
        setNumber: doneSets + i + 1,
        totalSets: exercise.targetSets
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
    this.audioCtx = null;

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
      category: item.exercise.category,
      categoryType: item.exercise.categoryType,
      metricType: item.exercise.metricType,
      unit: item.exercise.unit,
      amount: item.amount,
      setNumber: item.setNumber,
      totalSets: item.totalSets
    };
  }

  // ---------- управление сессией ----------

  start() {
    if (this.finished || this.running) return;
    if (this.items.length === 0) return;

    this.unlockAudio();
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
        this.playBeep(520, 0.06, 0.08);
      } else {
        this.playBeep(660, 0.08, 0.12);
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

    this.playBeep(880, 0.14, 0.2);
    this.armPhaseTimer();
    this.emitPhase();
  }

  finishWork({ log = true } = {}) {
    const item = this.currentItem;

    if (log) this.logCurrentSet();

    if (log && item) {
      if (isTimeItem(item)) {
        hapticNotification('SUCCESS', { enabled: this.isVibrationEnabled() });
        this.playBeep(880, 0.16, 0.25);
        setTimeout(() => this.playBeep(1318, 0.3, 0.25), 180);
      } else {
        hapticImpact('MEDIUM', { enabled: this.isVibrationEnabled() });
        this.playBeep(880, 0.12, 0.2);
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
      this.playBeep(880, 0.16, 0.25);
      setTimeout(() => this.playBeep(1318, 0.3, 0.25), 180);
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

  unlockAudio() {
    const AudioCtx = globalThis.window?.AudioContext || globalThis.window?.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.audioCtx) this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  playBeep(freq = 880, duration = 0.18, volume = 0.2) {
    if (!this.isSoundEnabled() || !this.audioCtx) return;

    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch {
      // Браузер может блокировать автовоспроизведение — молча игнорируем.
    }
  }

  // ---------- события ----------

  emitPhase() {
    if (this.onPhaseChange) this.onPhaseChange(this.getView());
  }

  emitTick() {
    if (this.onTick) this.onTick(this.getView());
  }
}

