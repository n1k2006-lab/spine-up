import { hapticImpact, hapticNotification, requestWakeLock, releaseWakeLock } from './native.js';
import { playBeep, unlockAudio } from './audio.js';

export class WorkoutTimer {
  constructor({ onTick, onComplete, getSettings }) {
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.getSettings = getSettings;

    this.totalSeconds = 45;
    this.remainingMs = 45000;
    this.running = false;
    this.endTimestamp = null;
    this.intervalId = null;
    this.lastBeepSecond = null;
  }

  setDuration(seconds) {
    this.stop();
    this.totalSeconds = Math.max(5, Math.round(seconds));
    this.remainingMs = this.totalSeconds * 1000;
    this.lastBeepSecond = null;
    this.emitTick();
  }

  start() {
    if (this.running) return;
    if (this.remainingMs <= 0) {
      this.remainingMs = this.totalSeconds * 1000;
    }

    // Общий AudioContext из js/audio.js — разблокируем его по действию пользователя.
    unlockAudio();
    this.running = true;
    this.endTimestamp = Date.now() + this.remainingMs;

    // Держим экран включённым, пока идёт подход.
    void requestWakeLock();

    this.intervalId = setInterval(() => this.handleTick(), 100);
    this.emitTick();
  }

  pause() {
    if (!this.running) return;
    this.remainingMs = Math.max(0, this.endTimestamp - Date.now());
    this.running = false;
    clearInterval(this.intervalId);
    this.intervalId = null;
    void releaseWakeLock();
    this.emitTick();
  }

  toggle() {
    if (this.running) {
      this.pause();
    } else {
      this.start();
    }
  }

  reset() {
    this.stop();
    this.remainingMs = this.totalSeconds * 1000;
    this.lastBeepSecond = null;
    this.emitTick();
  }

  stop() {
    this.running = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    void releaseWakeLock();
  }

  isVibrationEnabled() {
    const settings = this.getSettings ? this.getSettings() : null;
    return settings ? settings.vibrate !== false : true;
  }

  isSoundEnabled() {
    const settings = this.getSettings ? this.getSettings() : null;
    return settings ? settings.sound !== false : true;
  }

  handleTick() {
    this.remainingMs = Math.max(0, this.endTimestamp - Date.now());
    const remainingSec = Math.ceil(this.remainingMs / 1000);

    // Короткий сигнал на последних 3 секундах
    if (remainingSec > 0 && remainingSec <= 3 && this.lastBeepSecond !== remainingSec) {
      this.lastBeepSecond = remainingSec;
      playBeep(660, 0.08, 0.12, this.isSoundEnabled());
      hapticImpact('LIGHT', { enabled: this.isVibrationEnabled() });
    }

    this.emitTick();

    if (this.remainingMs <= 0) {
      this.stop();
      this.notifyFinish();
      if (this.onComplete) {
        this.onComplete({ totalSeconds: this.totalSeconds });
      }
    }
  }

  emitTick() {
    if (!this.onTick) return;
    this.onTick({
      remainingMs: this.remainingMs,
      remainingSeconds: Math.ceil(this.remainingMs / 1000),
      totalSeconds: this.totalSeconds,
      running: this.running
    });
  }

  notifyFinish() {
    const settings = this.getSettings ? this.getSettings() : { sound: true, vibrate: true };
    const soundOn = this.isSoundEnabled();

    playBeep(880, 0.16, 0.25, soundOn);
    if (soundOn) {
      setTimeout(() => playBeep(1046, 0.16, 0.25), 180);
      setTimeout(() => playBeep(1318, 0.35, 0.28), 360);
    }

    hapticNotification('SUCCESS', { enabled: settings.vibrate !== false });
  }
}

export function formatSeconds(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}
