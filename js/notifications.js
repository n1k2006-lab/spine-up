// Локальные напоминания SpineUp — только Android, полностью офлайн (без серверов).
//
// ВАЖНО: проект работает без бандлера, поэтому здесь НЕЛЬЗЯ использовать
// bare-imports вида `import { LocalNotifications } from '@capacitor/local-notifications'`.
// Плагин доступен только через window.Capacitor.Plugins.LocalNotifications, а в браузере
// (GitHub Pages) все функции безопасно превращаются в no-op.

import { isNativeAndroid } from './native.js';
import { DEFAULT_REMINDERS, normalizeReminders } from './storage.js';

export const REMINDER_CHANNEL_ID = 'spineup_reminders';
export const REMINDER_CHANNEL_NAME = 'Напоминания SpineUp';
export const REMINDER_CHANNEL_DESCRIPTION = 'Замер роста, вечерняя декомпрессия и дневные чек-ины осанки';

// Фиксированные ID: перед планированием отменяем весь пул, чтобы не копить дубли.
export const REMINDER_IDS = {
  morningHeight: 101,
  eveningWorkout: 102,
  posturePing: [201, 202]
};
export const REMINDER_POOL_IDS = [
  REMINDER_IDS.morningHeight,
  REMINDER_IDS.eveningWorkout,
  ...REMINDER_IDS.posturePing
];
export const TEST_NOTIFICATION_ID = 999;
export const TEST_NOTIFICATION_DELAY_MS = 3000;

const REMINDER_TEXTS = {
  morningHeight: {
    title: 'Утренний замер роста',
    body: 'Замерь рост у стены сразу после сна и запиши в SpineUp',
    tab: 'height'
  },
  eveningWorkout: {
    title: 'Вечерняя разгрузка спины',
    body: 'Пора пройти комплекс декомпрессии и расслабить спину перед сном',
    tab: 'today'
  },
  posturePing: {
    title: 'Проверка осанки и челюсти',
    body: 'Расправь плечи, убери шею от экрана, расслабь челюсть',
    tab: 'today'
  }
};

function getPlugin() {
  return globalThis.window?.Capacitor?.Plugins?.LocalNotifications ?? null;
}

// Разбирает 'HH:MM' в { hour, minute }; мусор → null.
function parseReminderTime(value) {
  const [hour, minute] = String(value ?? '')
    .split(':')
    .map(Number);

  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  return { hour, minute };
}

function buildPayload(id, text, time) {
  const parsed = parseReminderTime(time);
  if (!parsed) return null;

  return {
    id,
    title: text.title,
    body: text.body,
    extra: { tab: text.tab },
    channelId: REMINDER_CHANNEL_ID,
    schedule: {
      on: { hour: parsed.hour, minute: parsed.minute },
      allowWhileIdle: true
    }
  };
}

// Чистая функция без Capacitor: по настройкам собирает список уведомлений
// (ежедневное повторение в заданное время). Так её легко покрыть юнит-тестами.
export function buildReminderPayloads(remindersConfig) {
  const reminders = normalizeReminders(remindersConfig ?? DEFAULT_REMINDERS);
  const payloads = [];

  if (reminders.morningHeight.enabled) {
    const payload = buildPayload(
      REMINDER_IDS.morningHeight,
      REMINDER_TEXTS.morningHeight,
      reminders.morningHeight.time
    );
    if (payload) payloads.push(payload);
  }

  if (reminders.eveningWorkout.enabled) {
    const payload = buildPayload(
      REMINDER_IDS.eveningWorkout,
      REMINDER_TEXTS.eveningWorkout,
      reminders.eveningWorkout.time
    );
    if (payload) payloads.push(payload);
  }

  if (reminders.posturePing.enabled) {
    reminders.posturePing.times
      .slice(0, REMINDER_IDS.posturePing.length)
      .forEach((time, index) => {
        const payload = buildPayload(
          REMINDER_IDS.posturePing[index],
          REMINDER_TEXTS.posturePing,
          time
        );
        if (payload) payloads.push(payload);
      });
  }

  return payloads;
}

export function isNotificationsSupported() {
  return Boolean(isNativeAndroid() && getPlugin());
}

// Канал нужен на Android 8+: importance 4 (HIGH) → баннер и вибрация.
export async function ensureNotificationChannel() {
  const plugin = getPlugin();
  if (!isNotificationsSupported() || !plugin?.createChannel) return false;

  try {
    await plugin.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: REMINDER_CHANNEL_NAME,
      description: REMINDER_CHANNEL_DESCRIPTION,
      importance: 4,
      vibration: true,
      lights: true,
      lightColor: '#38bdf8'
    });
    return true;
  } catch (err) {
    console.warn('[notifications] не удалось создать канал:', err?.message ?? err);
    return false;
  }
}

// 'granted' | 'denied' | 'prompt' | 'unsupported'
export async function checkNotificationPermission() {
  const plugin = getPlugin();
  if (!isNotificationsSupported() || !plugin?.checkPermissions) {
    return isNotificationsSupported() ? 'prompt' : 'unsupported';
  }

  try {
    const status = await plugin.checkPermissions();
    if (status?.display === 'granted') return 'granted';
    if (status?.display === 'denied') return 'denied';
    return 'prompt';
  } catch (err) {
    console.warn('[notifications] checkPermissions failed:', err?.message ?? err);
    return 'prompt';
  }
}

// 'granted' | 'denied' | 'unsupported'
export async function requestNotificationPermission() {
  const plugin = getPlugin();
  if (!isNotificationsSupported() || !plugin) return 'unsupported';

  try {
    const current = (await plugin.checkPermissions?.()) ?? null;
    if (current?.display === 'granted') return 'granted';

    const requested = (await plugin.requestPermissions?.()) ?? current;
    return requested?.display === 'granted' ? 'granted' : 'denied';
  } catch (err) {
    console.warn('[notifications] requestPermissions failed:', err?.message ?? err);
    return 'denied';
  }
}

async function scheduleOneByOne(plugin, payload, scheduledIds) {
  try {
    await plugin.schedule({ notifications: [payload] });
    scheduledIds.push(payload.id);
    return true;
  } catch (err) {
    // На части прошивок allowWhileIdle / exact alarms ограничены — пробуем без него.
    try {
      const fallback = { ...payload, schedule: { on: payload.schedule.on } };
      await plugin.schedule({ notifications: [fallback] });
      scheduledIds.push(payload.id);
      return true;
    } catch (fallbackErr) {
      console.warn(
        `[notifications] не удалось запланировать уведомление ${payload.id}:`,
        fallbackErr?.message ?? fallbackErr ?? err?.message ?? err
      );
      return false;
    }
  }
}

// Пересобирает расписание: отменяет старый пул ID и планирует включённые напоминания.
// Возвращает { supported, scheduledIds } — список реально запланированных ID.
export async function syncReminders(remindersConfig) {
  const plugin = getPlugin();
  if (!isNotificationsSupported() || !plugin) return { supported: false, scheduledIds: [] };

  const scheduledIds = [];

  try {
    await ensureNotificationChannel();

    try {
      await plugin.cancel?.({ notifications: REMINDER_POOL_IDS.map((id) => ({ id })) });
    } catch (err) {
      console.warn('[notifications] не удалось отменить старые уведомления:', err?.message ?? err);
    }

    const payloads = buildReminderPayloads(remindersConfig);
    if (payloads.length === 0) return { supported: true, scheduledIds };

    try {
      await plugin.schedule({ notifications: payloads });
      scheduledIds.push(...payloads.map((payload) => payload.id));
    } catch (err) {
      console.warn(
        '[notifications] пакетное планирование не удалось, планируем по одному:',
        err?.message ?? err
      );
      for (const payload of payloads) {
        await scheduleOneByOne(plugin, payload, scheduledIds);
      }
    }
  } catch (err) {
    console.warn('[notifications] syncReminders failed:', err?.message ?? err);
  }

  return { supported: true, scheduledIds };
}

// Тестовое уведомление через 3 секунды — чтобы сразу проверить звук и иконку.
export async function sendTestNotification() {
  const plugin = getPlugin();
  if (!isNotificationsSupported() || !plugin) return false;

  try {
    await ensureNotificationChannel();
    await plugin.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: 'SpineUp: тестовое напоминание',
          body: 'Если ты это видишь — локальные напоминания работают 👍',
          channelId: REMINDER_CHANNEL_ID,
          schedule: { at: new Date(Date.now() + TEST_NOTIFICATION_DELAY_MS) }
        }
      ]
    });
    return true;
  } catch (err) {
    console.warn('[notifications] тестовое уведомление не отправлено:', err?.message ?? err);
    return false;
  }
}

// Тап по уведомлению → открыть нужную вкладку (extra.tab из payload).
export function setupNotificationTapHandler(onOpenTab) {
  const plugin = getPlugin();
  if (!isNotificationsSupported() || !plugin?.addListener) return () => {};

  let handle = null;
  let cancelled = false;

  try {
    const maybeHandle = plugin.addListener('localNotificationActionPerformed', (event) => {
      const tab = event?.notification?.extra?.tab ?? event?.extra?.tab;
      if (typeof tab !== 'string' || !tab) return;

      try {
        onOpenTab?.(tab);
      } catch (err) {
        console.warn('[notifications] обработчик тапа упал:', err?.message ?? err);
      }
    });

    if (maybeHandle && typeof maybeHandle.then === 'function') {
      maybeHandle
        .then((resolved) => {
          if (cancelled) resolved?.remove?.();
          else handle = resolved;
        })
        .catch((err) => console.warn('[notifications] listener failed:', err?.message ?? err));
    } else {
      handle = maybeHandle;
    }
  } catch (err) {
    console.warn('[notifications] не удалось подписаться на тап:', err?.message ?? err);
  }

  return () => {
    cancelled = true;
    try {
      handle?.remove?.();
    } catch (err) {
      console.warn('[notifications] listener removal failed:', err?.message ?? err);
    }
    handle = null;
  };
}

