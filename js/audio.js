// Общий звуковой слой SpineUp: один AudioContext на всё приложение.
//
// Раньше таймер и авто-тренировка создавали каждый свой AudioContext, из-за чего
// на Android WebView копились «висящие» контексты (лимит ~6 на страницу, дальше
// звук просто замолкал). Держим единственный синглтон в этом модуле.
//
// Модуль не трогает DOM и настройки: громкость/включённость передаёт вызывающий
// код через аргумент `enabled`, поэтому он одинаково работает и в APK, и в Node.

let audioCtx = null;

function getAudioContext() {
  const win = globalThis.window;
  const AudioCtor = win?.AudioContext || win?.webkitAudioContext;
  if (!AudioCtor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioCtor();
    } catch {
      // WebView может запретить создание контекста до действия пользователя.
      return null;
    }
  }

  return audioCtx;
}

// «Разбудить» контекст нужно из обработчика клика: без этого браузер
// блокирует автовоспроизведение и первые сигналы теряются.
export function unlockAudio() {
  const ctx = getAudioContext();
  if (!ctx) return null;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  return ctx;
}

// Короткий синусоидальный сигнал. `enabled === false` — звук выключен в настройках.
export function playBeep(freq = 880, duration = 0.18, volume = 0.2, enabled = true) {
  if (!enabled) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Браузер может блокировать автовоспроизведение — молча игнорируем.
  }
}
