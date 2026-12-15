// Безопасные обёртки над нативными плагинами Capacitor.
//
// ВАЖНО: проект работает без бандлера, поэтому здесь НЕЛЬЗЯ использовать
// bare-imports вида `import { App } from '@capacitor/app'` — в браузере такие
// модули недоступны. Доступ к плагинам идёт только через window.Capacitor.Plugins,
// а при его отсутствии (GitHub Pages / обычный браузер) включаются веб-фоллбэки.

const STATUS_BAR_COLOR = '#0b1120';

export function isNativeAndroid() {
  return Boolean(globalThis.window?.Capacitor?.isNativePlatform?.());
}

function getPlugin(name) {
  return globalThis.window?.Capacitor?.Plugins?.[name] ?? null;
}

// Плагины возвращают промисы; глушим их отказ, чтобы не ловить unhandled rejection.
function callPlugin(fn, args) {
  try {
    const result = fn?.(args);
    if (result && typeof result.catch === 'function') {
      result.catch((err) => console.warn('[native] plugin call failed:', err));
    }
    return true;
  } catch (err) {
    console.warn('[native] plugin call threw:', err);
    return false;
  }
}

function vibrate(pattern) {
  if (typeof navigator?.vibrate !== 'function') return false;
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

// ========================
// Status Bar
// ========================

export function initStatusBar() {
  const StatusBar = getPlugin('StatusBar');
  if (!StatusBar) return false;

  callPlugin(() => StatusBar.setOverlaysWebView?.({ overlay: false }));
  callPlugin(() => StatusBar.setBackgroundColor?.({ color: STATUS_BAR_COLOR }));
  callPlugin(() => StatusBar.setStyle?.({ style: 'DARK' }));

  return true;
}

// ========================
// Haptics
// ========================

export function hapticImpact(style = 'LIGHT', { enabled = true } = {}) {
  if (!enabled) return false;

  const Haptics = getPlugin('Haptics');
  if (Haptics?.impact) return callPlugin(() => Haptics.impact({ style }));

  return vibrate(10);
}

export function hapticNotification(type = 'SUCCESS', { enabled = true } = {}) {
  if (!enabled) return false;

  const Haptics = getPlugin('Haptics');
  if (Haptics?.notification) return callPlugin(() => Haptics.notification({ type }));

  return vibrate([20, 40, 60]);
}

// ========================
// App (back button / exit)
// ========================

export function setupBackButton(handler) {
  const App = getPlugin('App');
  if (!App?.addListener) return () => {};

  let handle = null;
  let cancelled = false;

  try {
    const maybeHandle = App.addListener('backButton', (event) => handler(event));

    if (maybeHandle && typeof maybeHandle.then === 'function') {
      maybeHandle
        .then((resolved) => {
          if (cancelled) resolved?.remove?.();
          else handle = resolved;
        })
        .catch((err) => console.warn('[native] backButton listener failed:', err));
    } else {
      handle = maybeHandle;
    }
  } catch (err) {
    console.warn('[native] backButton subscription failed:', err);
  }

  return () => {
    cancelled = true;
    try {
      handle?.remove?.();
    } catch (err) {
      console.warn('[native] backButton removal failed:', err);
    }
    handle = null;
  };
}

export function exitApp() {
  const App = getPlugin('App');
  if (!App?.exitApp) return false;
  return callPlugin(() => App.exitApp());
}

// ========================
// Screen Wake Lock
// ========================

let wakeLockSentinel = null;
let wakeLockWanted = false;
let visibilityBound = false;

function onVisibilityChange() {
  // Браузер отпускает wake lock при уходе в фон — запрашиваем снова, пока он нужен.
  if (wakeLockWanted && globalThis.document?.visibilityState === 'visible') {
    void requestWakeLock();
  }
}

function bindVisibilityListener() {
  if (visibilityBound || typeof globalThis.document?.addEventListener !== 'function') return;
  globalThis.document.addEventListener('visibilitychange', onVisibilityChange);
  visibilityBound = true;
}

export async function requestWakeLock() {
  wakeLockWanted = true;

  if (typeof navigator?.wakeLock?.request !== 'function') return false;
  if (wakeLockSentinel && !wakeLockSentinel.released) return true;

  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel?.addEventListener?.('release', () => {
      wakeLockSentinel = null;
    });
    bindVisibilityListener();
    return true;
  } catch (err) {
    wakeLockSentinel = null;
    console.warn('[native] wake lock недоступен:', err?.message ?? err);
    return false;
  }
}

export async function releaseWakeLock() {
  wakeLockWanted = false;

  const sentinel = wakeLockSentinel;
  wakeLockSentinel = null;
  if (!sentinel) return false;

  try {
    await sentinel.release();
    return true;
  } catch (err) {
    console.warn('[native] wake lock release failed:', err);
    return false;
  }
}

export function isWakeLockActive() {
  return Boolean(wakeLockSentinel && !wakeLockSentinel.released);
}
