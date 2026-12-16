import { DAILY_HABITS, EXERCISE_CATEGORIES, CUSTOM_EXERCISE_METRICS } from './exercises.js';
import {
  getTodayKey,
  shiftDateKey,
  formatDateRu,
  formatShortDate,
  loadState,
  saveState,
  ensureDayData,
  getDayExercise,
  getDayCompletion,
  getEffectiveExerciseList,
  findExerciseDef,
  getBaseExerciseDef,
  setExerciseOverride,
  resetExerciseOverride,
  addCustomExercise,
  deleteCustomExercise,
  calculateStreak,
  getLast30DaysStats,
  saveHeightEntry,
  deleteHeightEntry,
  resetDay,
  clearAllData,
  exportBackupJson,
  parseImportJson,
  isValidReminderTime
} from './storage.js';
import { getProgressionSuggestions, applyProgressionSuggestion, dismissProgressionSuggestion } from './progression.js';
import { HEIGHT_CHART_RANGES, buildHeightSeries, drawHeightChart } from './chart.js';
import { WorkoutTimer, formatSeconds } from './timer.js';
import { buildWorkoutItems, WorkoutSession, WORKOUT_PHASES } from './workout.js';
import { hapticImpact, initStatusBar, setupBackButton, exitApp } from './native.js';
import {
  isNotificationsSupported,
  checkNotificationPermission,
  requestNotificationPermission,
  syncReminders,
  sendTestNotification,
  setupNotificationTapHandler
} from './notifications.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // r = 52 в SVG

// Действия, на которые даём лёгкий тактильный отклик
const HAPTIC_ACTIONS = new Set(['toggle-done', 'sets-inc', 'sets-dec', 'amount-inc', 'amount-dec']);

let state = loadState();
let selectedDate = getTodayKey();
let activeTab = 'today';
let activeTimerExerciseId = null;
let activeModalExerciseId = null;
let heightChartRange = '14'; // id из HEIGHT_CHART_RANGES: '14' | '30' | 'all'
let lastHeightFormDate = null;
let toastTimer = null;
let workout = null;
let lastWorkoutPhase = null;
// 'granted' | 'denied' | 'prompt' | 'unsupported' — статус разрешения на уведомления
let notificationPermission = 'unsupported';

// DOM-элементы
const els = {
  streakBadge: document.getElementById('streak-badge'),
  dateBar: document.getElementById('date-bar'),
  prevDayBtn: document.getElementById('prev-day-btn'),
  nextDayBtn: document.getElementById('next-day-btn'),
  currentDateLabel: document.getElementById('current-date-label'),
  todayBtn: document.getElementById('today-btn'),

  dailyProgressText: document.getElementById('daily-progress-text'),
  dailyProgressFill: document.getElementById('daily-progress-fill'),
  dailyVolumeText: document.getElementById('daily-volume-text'),
  exercisesList: document.getElementById('exercises-list'),
  habitsList: document.getElementById('habits-list'),
  progressionSuggestions: document.getElementById('progression-suggestions'),
  addCustomBtn: document.getElementById('add-custom-btn'),

  startWorkoutBtn: document.getElementById('start-workout-btn'),
  profileSwitch: document.getElementById('profile-switch'),

  workoutModal: document.getElementById('workout-modal'),
  workoutPhaseChip: document.getElementById('workout-phase-chip'),
  workoutTitle: document.getElementById('workout-title'),
  workoutPosition: document.getElementById('workout-position'),
  workoutBody: document.getElementById('workout-body'),
  workoutClose: document.getElementById('workout-close'),

  historyStats: document.getElementById('history-stats'),
  historyGrid: document.getElementById('history-grid'),

  heightForm: document.getElementById('height-form'),
  heightMorning: document.getElementById('height-morning'),
  heightEvening: document.getElementById('height-evening'),
  heightNote: document.getElementById('height-note'),
  heightDiffSummary: document.getElementById('height-diff-summary'),
  heightLogList: document.getElementById('height-log-list'),
  heightChart: document.getElementById('height-chart'),
  heightChartEmpty: document.getElementById('height-chart-empty'),
  heightChartDiff: document.getElementById('height-chart-diff'),
  chartRangeSwitch: document.getElementById('chart-range-switch'),

  toggleSound: document.getElementById('toggle-sound'),
  toggleVibrate: document.getElementById('toggle-vibrate'),
  toggleExtraBlock: document.getElementById('toggle-extra-block'),
  selectPrepSeconds: document.getElementById('select-prep-seconds'),
  selectRestSeconds: document.getElementById('select-rest-seconds'),
  selectWorkoutOrder: document.getElementById('select-workout-order'),
  remindersStatus: document.getElementById('reminders-status'),
  remindersNote: document.getElementById('reminders-note'),
  reminderMorningEnabled: document.getElementById('reminder-morning-enabled'),
  reminderMorningTime: document.getElementById('reminder-morning-time'),
  reminderEveningEnabled: document.getElementById('reminder-evening-enabled'),
  reminderEveningTime: document.getElementById('reminder-evening-time'),
  reminderPostureEnabled: document.getElementById('reminder-posture-enabled'),
  reminderPostureTime0: document.getElementById('reminder-posture-time-0'),
  reminderPostureTime1: document.getElementById('reminder-posture-time-1'),
  reminderTestBtn: document.getElementById('reminder-test-btn'),
  exportBtn: document.getElementById('export-btn'),
  importInput: document.getElementById('import-input'),
  resetDayBtn: document.getElementById('reset-day-btn'),
  clearAllBtn: document.getElementById('clear-all-btn'),

  exerciseModal: document.getElementById('exercise-modal'),
  modalBadge: document.getElementById('modal-badge'),
  modalTitle: document.getElementById('modal-title'),
  modalClose: document.getElementById('modal-close'),
  modalImg: document.getElementById('modal-img'),
  modalImgFallback: document.getElementById('modal-img-fallback'),
  modalTarget: document.getElementById('modal-target'),
  modalSteps: document.getElementById('modal-steps'),
  modalTip: document.getElementById('modal-tip'),
  goalSets: document.getElementById('goal-sets'),
  goalAmount: document.getElementById('goal-amount'),
  goalAmountLabel: document.getElementById('goal-amount-label'),
  goalEditorHint: document.getElementById('goal-editor-hint'),
  goalSaveBtn: document.getElementById('goal-save-btn'),
  goalResetBtn: document.getElementById('goal-reset-btn'),
  goalDeleteBtn: document.getElementById('goal-delete-btn'),

  customModal: document.getElementById('custom-modal'),
  customForm: document.getElementById('custom-exercise-form'),
  customCancel: document.getElementById('custom-cancel'),
  customTitle: document.getElementById('custom-title'),
  customCategory: document.getElementById('custom-category'),
  customMetric: document.getElementById('custom-metric'),
  customSets: document.getElementById('custom-sets'),
  customAmount: document.getElementById('custom-amount'),
  customAmountLabel: document.getElementById('custom-amount-label'),
  customMorning: document.getElementById('custom-morning'),
  customEvening: document.getElementById('custom-evening'),
  customTip: document.getElementById('custom-tip'),

  timerModal: document.getElementById('timer-modal'),
  timerExerciseName: document.getElementById('timer-exercise-name'),
  timerClose: document.getElementById('timer-close'),
  timerProgressRing: document.getElementById('timer-progress-ring'),
  timerDisplay: document.getElementById('timer-display'),
  timerPresetBtns: document.getElementById('timer-preset-btns'),
  timerStartBtn: document.getElementById('timer-start-btn'),
  timerResetBtn: document.getElementById('timer-reset-btn'),
  timerLogBtn: document.getElementById('timer-log-btn'),

  toast: document.getElementById('toast')
};

const timer = new WorkoutTimer({
  getSettings: () => state.settings,
  onTick: ({ remainingMs, remainingSeconds, totalSeconds, running }) => {
    els.timerDisplay.textContent = formatSeconds(remainingSeconds);
    const ratio = totalSeconds > 0 ? remainingMs / (totalSeconds * 1000) : 0;
    const offset = RING_CIRCUMFERENCE * (1 - ratio);
    els.timerProgressRing.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    els.timerProgressRing.style.strokeDashoffset = String(offset);
    els.timerStartBtn.textContent = running ? 'Пауза' : 'Старт';
  },
  onComplete: () => {
    showToast('Подход завершён! Нажми «Засчитать подход»');
  }
});

// ========================
// Вспомогательные функции
// ========================

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2600);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function registerServiceWorker() {
  // Внутри APK (Capacitor) файлы отдаёт локальный сервер WebView — кэш SW там только мешает обновлениям.
  const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
  const canRegister = 'serviceWorker' in navigator && location.protocol.startsWith('http') && !isNative;

  if (!canRegister) return;

  navigator.serviceWorker.register('./sw.js').catch((err) => {
    console.warn('SW registration failed:', err);
  });
}

// ========================
// Рендер интерфейса
// ========================

function activeExerciseList() {
  return getEffectiveExerciseList(state);
}

// Актуальное (эффективное) определение упражнения: базовое или своё,
// уже с учётом exerciseOverrides.
function findExercise(exId) {
  return findExerciseDef(state, exId);
}

function chartRangeDays() {
  const range = HEIGHT_CHART_RANGES.find((item) => item.id === heightChartRange);
  return range ? range.days : 0;
}

function chipClassFor(categoryType) {
  if (categoryType === 'strength') return 'category-chip strength';
  if (categoryType === 'relax') return 'category-chip relax';
  return 'category-chip';
}

function renderAll() {
  renderHeader();
  renderTodayTab();
  renderHistoryTab();
  renderHeightTab();
  renderSettingsTab();
  renderProfileSwitch();
}

function renderProfileSwitch() {
  if (!els.profileSwitch) return;
  els.profileSwitch.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.profile === state.settings.profile);
  });
}

function renderHeader() {
  const today = getTodayKey();
  const streak = calculateStreak(state);
  els.streakBadge.textContent = `🔥 ${streak} дн.`;
  els.currentDateLabel.textContent = formatDateRu(selectedDate);

  const isToday = selectedDate === today;
  els.todayBtn.classList.toggle('hidden', isToday);
  els.nextDayBtn.disabled = isToday;
  els.nextDayBtn.style.opacity = isToday ? '0.4' : '1';
}

function renderTodayTab() {
  const list = activeExerciseList();
  const stats = getDayCompletion(state, selectedDate, list);
  els.dailyProgressText.textContent = `${stats.completedCount} / ${stats.totalCount} • ${stats.percent}%`;
  els.dailyProgressFill.style.width = `${stats.percent}%`;
  els.dailyVolumeText.textContent =
    `Подходов: ${stats.totalSets} • Время: ${stats.totalSeconds} сек • Повторений: ${stats.totalReps}`;

  renderProgressionCard(list);

  // Карточки упражнений
  els.exercisesList.innerHTML = list.map((ex) => {
    const entry = getDayExercise(state, selectedDate, ex.id);
    const chipClass = chipClassFor(ex.categoryType);

    return `
      <article class="exercise-card ${entry.done ? 'completed' : ''}" data-ex-id="${ex.id}">
        <div class="ex-top">
          <img
            class="ex-thumb"
            src="${ex.image}"
            alt="${escapeHtml(ex.title)}"
            data-action="info"
            onerror="this.style.opacity='0.25'"
          />
          <div class="ex-info">
            <span class="${chipClass}">${escapeHtml(ex.category)}</span>
            <div class="ex-title-row">
              <div class="ex-title-main">
                <h3 class="ex-title">${escapeHtml(ex.title)}</h3>
                ${ex.isCustom ? '<span class="custom-flag">своё</span>' : ''}
              </div>
              <button
                class="check-toggle"
                type="button"
                data-action="toggle-done"
                aria-label="Отметить выполненным"
              >${entry.done ? '✓' : ''}</button>
            </div>
            <div class="ex-target">Цель: ${escapeHtml(ex.targetText)}</div>
          </div>
        </div>

        <div class="ex-controls">
          <div class="stepper-box">
            <span class="stepper-label">Подходы (цель ${ex.targetSets})</span>
            <div class="stepper-row">
              <button class="step-btn" type="button" data-action="sets-dec">−</button>
              <span class="stepper-val">${entry.sets}</span>
              <button class="step-btn" type="button" data-action="sets-inc">+</button>
            </div>
          </div>
          <div class="stepper-box">
            <span class="stepper-label">За подход (${ex.unit})</span>
            <div class="stepper-row">
              <button class="step-btn" type="button" data-action="amount-dec">−</button>
              <span class="stepper-val">${entry.amount}</span>
              <button class="step-btn" type="button" data-action="amount-inc">+</button>
            </div>
          </div>
        </div>

        <div class="ex-footer">
          <button class="btn btn-secondary" type="button" data-action="info">📖 Инфо</button>
          <button class="btn btn-primary" type="button" data-action="timer">⏱ Таймер</button>
        </div>
      </article>
    `;
  }).join('');

  // Бытовые привычки
  const dayData = state.days[selectedDate];
  els.habitsList.innerHTML = DAILY_HABITS.map((habit) => {
    const checked = Boolean(dayData?.habits?.[habit.id]);
    return `
      <label class="habit-item ${checked ? 'checked' : ''}">
        <input type="checkbox" data-habit-id="${habit.id}" ${checked ? 'checked' : ''} />
        <span class="habit-text">${escapeHtml(habit.label)}</span>
      </label>
    `;
  }).join('');
}

// ========================
// Мягкая прогрессия: компактная карточка над списком упражнений
// ========================

function renderProgressionCard(list = activeExerciseList()) {
  if (!els.progressionSuggestions) return;

  // Подсказки актуальны только для сегодняшнего дня.
  if (selectedDate !== getTodayKey()) {
    els.progressionSuggestions.innerHTML = '';
    return;
  }

  const suggestions = getProgressionSuggestions(state, list, { limit: 2 });
  if (suggestions.length === 0) {
    els.progressionSuggestions.innerHTML = '';
    return;
  }

  const items = suggestions
    .map(
      (suggestion) => `
        <div class="progression-item">
          <div class="progression-text">
            🔥 «${escapeHtml(suggestion.title)}» закрыто ${suggestion.days} дня подряд —
            поднять цель с ${suggestion.currentAmount} до ${suggestion.nextAmount} ${escapeHtml(suggestion.unit)}?
          </div>
          <div class="progression-actions">
            <button class="btn btn-primary" type="button" data-progression-action="accept" data-ex-id="${suggestion.exerciseId}">Поднять</button>
            <button class="btn btn-secondary" type="button" data-progression-action="dismiss" data-ex-id="${suggestion.exerciseId}">Позже</button>
          </div>
        </div>
      `
    )
    .join('');

  els.progressionSuggestions.innerHTML = `
    <div class="card progression-card">
      <div class="progression-title">Мягкая прогрессия нагрузки</div>
      ${items}
    </div>
  `;
}

// ========================
// График динамики роста
// ========================

function renderHeightChart() {
  if (!els.heightChart) return;

  const series = buildHeightSeries(state.heights, { rangeDays: chartRangeDays() });

  els.chartRangeSwitch?.querySelectorAll('[data-chart-range]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.chartRange === heightChartRange);
  });

  if (els.heightChartDiff) {
    els.heightChartDiff.textContent =
      series.averageDiff === null
        ? 'Средняя просадка: —'
        : `Средняя просадка: ${series.averageDiff.toFixed(1)} см`;
  }

  const enough = series.hasEnoughData;
  els.heightChart.classList.toggle('hidden', !enough);
  els.heightChartEmpty?.classList.toggle('hidden', enough);

  // Внутри скрытой вкладки canvas имеет нулевую ширину — рисуем только на активной.
  if (!enough || activeTab !== 'height') return;
  drawHeightChart(els.heightChart, series);
}

function renderHistoryTab() {
  const { activeDays, perfectDays, totalSets30, daysList } = getLast30DaysStats(state);

  els.historyStats.innerHTML = `
    <div class="stat-card">
      <div class="stat-num">${activeDays}</div>
      <div class="stat-lbl">Активных дн. / 30</div>
    </div>
    <div class="stat-card">
      <div class="stat-num">${perfectDays}</div>
      <div class="stat-lbl">На 100% / 30</div>
    </div>
    <div class="stat-card">
      <div class="stat-num">${totalSets30}</div>
      <div class="stat-lbl">Подходов за 30 дн.</div>
    </div>
  `;

  els.historyGrid.innerHTML = daysList.map((item) => {
    const classes = ['day-cell'];
    if (item.isFull) classes.push('full');
    else if (item.hasActivity) classes.push('partial');
    if (item.dateKey === selectedDate) classes.push('selected');

    return `
      <button class="${classes.join(' ')}" type="button" data-date-key="${item.dateKey}">
        <div class="day-cell-date">${formatShortDate(item.dateKey)}</div>
        <div class="day-cell-pct">${item.percent}%</div>
      </button>
    `;
  }).join('');
}

function renderHeightTab(forceFormFill = false) {
  const currentEntry = state.heights[selectedDate];

  // Поля формы перезаполняем только при смене даты или после сохранения/удаления замера,
  // чтобы не стирать введённые, но ещё не сохранённые значения при любом renderAll().
  if (forceFormFill || lastHeightFormDate !== selectedDate) {
    els.heightMorning.value = currentEntry?.morning ?? '';
    els.heightEvening.value = currentEntry?.evening ?? '';
    els.heightNote.value = currentEntry?.note ?? '';
    lastHeightFormDate = selectedDate;
  }

  const sortedKeys = Object.keys(state.heights).sort((a, b) => b.localeCompare(a));

  if (sortedKeys.length === 0) {
    els.heightDiffSummary.innerHTML = `
      <h2 class="card-title">Статистика роста</h2>
      <p class="muted-text" style="margin-bottom:0">
        Пока нет замеров. Сделай первый замер утром у стены и вечером после комплекса.
      </p>
    `;
    els.heightLogList.innerHTML = '';
    renderHeightChart();
    return;
  }

  const mornings = sortedKeys
    .map((k) => state.heights[k].morning)
    .filter((v) => v !== null);
  const evenings = sortedKeys
    .map((k) => state.heights[k].evening)
    .filter((v) => v !== null);

  const avgMorning = mornings.length
    ? (mornings.reduce((a, b) => a + b, 0) / mornings.length).toFixed(1)
    : '—';
  const avgEvening = evenings.length
    ? (evenings.reduce((a, b) => a + b, 0) / evenings.length).toFixed(1)
    : '—';
  const maxHeight = mornings.length ? Math.max(...mornings).toFixed(1) : '—';

  els.heightDiffSummary.innerHTML = `
    <h2 class="card-title">Сводка по замерам (${sortedKeys.length})</h2>
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-num">${avgMorning}</div>
        <div class="stat-lbl">Среднее утро</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${avgEvening}</div>
        <div class="stat-lbl">Средний вечер</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${maxHeight}</div>
        <div class="stat-lbl">Максимум (см)</div>
      </div>
    </div>
  `;

  els.heightLogList.innerHTML = sortedKeys.map((dateKey) => {
    const item = state.heights[dateKey];
    const mStr = item.morning !== null ? `Утро: ${item.morning.toFixed(1)} см` : '';
    const eStr = item.evening !== null ? `Вечер: ${item.evening.toFixed(1)} см` : '';
    let diffStr = '';
    if (item.morning !== null && item.evening !== null) {
      const diff = (item.morning - item.evening).toFixed(1);
      diffStr = ` • Просадка: ${diff} см`;
    }

    return `
      <div class="height-entry">
        <div>
          <div class="height-values">${[mStr, eStr].filter(Boolean).join(' / ')}</div>
          <div class="height-sub">
            ${formatDateRu(dateKey)}${diffStr}${item.note ? ` — ${escapeHtml(item.note)}` : ''}
          </div>
        </div>
        <button class="icon-btn" type="button" data-delete-height="${dateKey}" aria-label="Удалить замер">🗑</button>
      </div>
    `;
  }).join('');

  renderHeightChart();
}


function renderSettingsTab() {
  els.toggleSound.checked = Boolean(state.settings.sound);
  els.toggleVibrate.checked = Boolean(state.settings.vibrate);
  els.toggleExtraBlock.checked = Boolean(state.settings.includeExtraBlock);
  els.selectPrepSeconds.value = String(state.settings.prepSeconds);
  els.selectRestSeconds.value = String(state.settings.restSeconds);
  els.selectWorkoutOrder.value = state.settings.workoutOrder === 'sets' ? 'sets' : 'circuit';
  renderReminderSettings();
}

// ========================
// Напоминания (локальные уведомления Android)
// ========================

const REMINDER_STATUS_LABELS = {
  granted: 'Разрешены',
  denied: 'Запрещены',
  prompt: 'Не запрошены',
  unsupported: 'Только APK'
};

const REMINDER_NOTE_WEB =
  'Локальные напоминания работают в Android-приложении (APK). Настройки сохраняются и включатся после установки APK.';

function renderReminderSettings() {
  const reminders = state.settings.reminders;

  els.reminderMorningEnabled.checked = reminders.morningHeight.enabled;
  els.reminderMorningTime.value = reminders.morningHeight.time;
  els.reminderEveningEnabled.checked = reminders.eveningWorkout.enabled;
  els.reminderEveningTime.value = reminders.eveningWorkout.time;
  els.reminderPostureEnabled.checked = reminders.posturePing.enabled;
  els.reminderPostureTime0.value = reminders.posturePing.times[0];
  els.reminderPostureTime1.value = reminders.posturePing.times[1];

  const supported = isNotificationsSupported();
  const status = supported ? notificationPermission : 'unsupported';

  els.remindersStatus.textContent = REMINDER_STATUS_LABELS[status] ?? REMINDER_STATUS_LABELS.unsupported;
  els.remindersStatus.className = `reminders-status ${status}`;

  if (!supported) {
    els.remindersNote.textContent = REMINDER_NOTE_WEB;
  } else if (status === 'granted') {
    els.remindersNote.textContent =
      'Разрешение выдано: напоминания придут в выбранное время, даже когда приложение закрыто.';
  } else if (status === 'denied') {
    els.remindersNote.textContent =
      'Уведомления запрещены. Разреши их для SpineUp в настройках Android — и напоминания заработают.';
  } else {
    els.remindersNote.textContent =
      'Разрешение ещё не запрошено: включи любой тумблер, и Android спросит его.';
  }
}

function getReminderTime(kind, index) {
  const reminder = state.settings.reminders[kind];
  if (Array.isArray(reminder.times)) return reminder.times[index] ?? reminder.times[0];
  return reminder.time;
}

// Пересобирает расписание в APK, если разрешение уже выдано. В вебе — no-op.
async function syncReminderSchedule() {
  if (!isNotificationsSupported()) return { supported: false, scheduledIds: [] };
  if (notificationPermission !== 'granted') return { supported: true, scheduledIds: [] };
  return syncReminders(state.settings.reminders);
}

async function handleReminderToggle(kind, input) {
  const wanted = input.checked;

  // В APK при включении сразу просим разрешение; отказ — откатываем тумблер.
  if (wanted && isNotificationsSupported()) {
    notificationPermission = await requestNotificationPermission();

    if (notificationPermission !== 'granted') {
      input.checked = false;
      renderReminderSettings();
      showToast(
        notificationPermission === 'denied'
          ? 'Уведомления запрещены в Android — напоминания не включены'
          : 'Не удалось получить разрешение на уведомления'
      );
      return;
    }
  }

  state.settings.reminders[kind].enabled = wanted;
  saveState(state);

  const result = await syncReminderSchedule();
  renderSettingsTab();

  if (!isNotificationsSupported()) {
    showToast('Настройки сохранены — напоминания включатся в APK');
    return;
  }

  if (wanted) {
    showToast(
      result.scheduledIds.length > 0
        ? `Напоминание включено (${result.scheduledIds.length} шт.)`
        : 'Не удалось запланировать напоминание'
    );
  } else {
    showToast('Напоминание выключено');
  }
}

function applyReminderTime(kind, index, input) {
  const value = input.value;

  if (!isValidReminderTime(value)) {
    input.value = getReminderTime(kind, index);
    showToast('Время нужно в формате ЧЧ:ММ');
    return;
  }

  const reminder = state.settings.reminders[kind];
  if (Array.isArray(reminder.times)) reminder.times[index] = value;
  else reminder.time = value;

  saveState(state);
  void syncReminderSchedule();
  if (!isNotificationsSupported()) showToast('Время сохранено');
}

function bindReminderEvents() {
  const toggles = [
    ['morningHeight', els.reminderMorningEnabled],
    ['eveningWorkout', els.reminderEveningEnabled],
    ['posturePing', els.reminderPostureEnabled]
  ];

  for (const [kind, input] of toggles) {
    input.addEventListener('change', () => {
      void handleReminderToggle(kind, input);
    });
  }

  const timeInputs = [
    ['morningHeight', 0, els.reminderMorningTime],
    ['eveningWorkout', 0, els.reminderEveningTime],
    ['posturePing', 0, els.reminderPostureTime0],
    ['posturePing', 1, els.reminderPostureTime1]
  ];

  for (const [kind, index, input] of timeInputs) {
    input.addEventListener('change', () => applyReminderTime(kind, index, input));
  }

  els.reminderTestBtn.addEventListener('click', () => {
    void sendReminderTest();
  });
}

async function sendReminderTest() {
  if (!isNotificationsSupported()) {
    showToast('Тест доступен в Android-приложении (APK)');
    return;
  }

  if (notificationPermission !== 'granted') {
    notificationPermission = await requestNotificationPermission();
    renderReminderSettings();
  }

  if (notificationPermission !== 'granted') {
    showToast('Разреши уведомления, чтобы увидеть тест');
    return;
  }

  const sent = await sendTestNotification();
  showToast(sent ? 'Тест придёт через 3 секунды' : 'Не удалось отправить тест');
}

// Стартовая инициализация: обработчик тапа + восстановление расписания после
// перезапуска приложения или импорта JSON-бэкапа (только при выданном разрешении).
async function initNotifications() {
  if (!isNotificationsSupported()) {
    notificationPermission = 'unsupported';
    renderReminderSettings();
    return;
  }

  setupNotificationTapHandler((tab) => {
    switchTab(tab);
    renderAll();
  });

  notificationPermission = await checkNotificationPermission();
  renderReminderSettings();

  if (notificationPermission === 'granted') {
    await syncReminders(state.settings.reminders);
  }
}

// ========================
// Модальные окна
// ========================

function openExerciseModal(exId) {
  const ex = findExercise(exId);
  if (!ex) return;

  activeModalExerciseId = ex.id;
  els.modalBadge.textContent = ex.category;
  els.modalBadge.className = chipClassFor(ex.categoryType);
  els.modalTitle.textContent = ex.title;
  els.modalTarget.textContent = `Рекомендация: ${ex.targetText}`;
  els.modalSteps.innerHTML = ex.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  els.modalTip.textContent = `💡 Совет: ${ex.tip}`;

  els.modalImg.classList.remove('hidden');
  els.modalImgFallback.classList.add('hidden');

  // Сначала — GIF-анимация (если есть), при ошибке загрузки — статичное превью,
  // и только если не загрузилось и оно, показываем текстовую заглушку.
  const primarySrc = ex.animation || ex.image;
  els.modalImg.src = primarySrc;
  els.modalImg.alt = ex.title;
  els.modalImg.onerror = () => {
    if (ex.image && ex.image !== primarySrc) {
      els.modalImg.onerror = () => {
        els.modalImg.classList.add('hidden');
        els.modalImgFallback.classList.remove('hidden');
      };
      els.modalImg.src = ex.image;
      return;
    }

    els.modalImg.classList.add('hidden');
    els.modalImgFallback.classList.remove('hidden');
  };

  renderGoalEditor(ex);
  els.exerciseModal.classList.remove('hidden');
}

function closeExerciseModal() {
  els.exerciseModal.classList.add('hidden');
  activeModalExerciseId = null;
}

// Быстрая настройка цели в модалке «Инфо».
function renderGoalEditor(ex) {
  if (!ex) return;

  const base = getBaseExerciseDef(state, ex.id);
  const isCustom = Boolean(ex.isCustom);
  const unitLabel = ex.metricType === 'time' ? 'Секунды за подход' : 'Повторения за подход';

  els.goalSets.value = String(ex.targetSets);
  els.goalAmount.value = String(ex.defaultAmount);
  els.goalAmountLabel.textContent = unitLabel;

  const baseHint = base ? `Стандарт: ${base.targetSets} × ${base.defaultAmount} ${base.unit}` : '';
  els.goalEditorHint.textContent = ex.hasCustomTarget
    ? `Своя цель · ${baseHint}`
    : isCustom
      ? 'Своё упражнение — цель можно менять в любой момент.'
      : baseHint;

  els.goalResetBtn.classList.toggle('hidden', !ex.hasCustomTarget);
  els.goalDeleteBtn.classList.toggle('hidden', !isCustom);
}

// «Значение на сегодня» подтягиваем только если подходов ещё нет.
function syncTodayAmountIfUntouched(exId, amount) {
  if (selectedDate !== getTodayKey()) return;

  const day = ensureDayData(state, selectedDate);
  const entry = day.exercises[exId];
  if (!entry || entry.done || (Number(entry.sets) || 0) > 0) return;

  const next = Math.min(600, Math.max(1, Math.round(Number(amount) || 0)));
  if (!next) return;

  entry.amount = next;
  saveState(state);
}

function saveGoalFromModal() {
  const ex = activeModalExerciseId ? findExercise(activeModalExerciseId) : null;
  if (!ex) return;

  const targetSets = Number(els.goalSets.value);
  const defaultAmount = Number(els.goalAmount.value);

  if (!Number.isFinite(targetSets) || targetSets < 1 || !Number.isFinite(defaultAmount) || defaultAmount < 1) {
    showToast('Укажи подходы и значение за подход');
    return;
  }

  setExerciseOverride(state, ex.id, { targetSets, defaultAmount });
  syncTodayAmountIfUntouched(ex.id, defaultAmount);

  renderAll();
  renderGoalEditor(findExercise(ex.id));
  showToast('Цель обновлена');
}

function resetGoalFromModal() {
  const ex = activeModalExerciseId ? findExercise(activeModalExerciseId) : null;
  if (!ex) return;

  resetExerciseOverride(state, ex.id);
  syncTodayAmountIfUntouched(ex.id, findExercise(ex.id)?.defaultAmount);
  renderAll();
  renderGoalEditor(findExercise(ex.id));
  showToast('Цель сброшена к стандарту');
}

function deleteCustomFromModal() {
  const ex = activeModalExerciseId ? findExercise(activeModalExerciseId) : null;
  if (!ex || !ex.isCustom) return;

  if (!confirm(`Удалить «${ex.title}»? Прошлая история тренировок сохранится.`)) return;

  deleteCustomExercise(state, ex.id);
  closeExerciseModal();
  renderAll();
  showToast('Упражнение удалено');
}

function openCustomModal() {
  els.customForm.reset();
  els.customSets.value = '3';
  els.customAmount.value = String(CUSTOM_EXERCISE_METRICS[0].defaultAmount);
  els.customMorning.checked = true;
  els.customEvening.checked = true;
  els.customCategory.value = EXERCISE_CATEGORIES[1].categoryType;
  els.customMetric.value = CUSTOM_EXERCISE_METRICS[0].id;
  updateCustomAmountLabel();

  els.customModal.classList.remove('hidden');
  setTimeout(() => els.customTitle.focus(), 50);
}

function closeCustomModal() {
  els.customModal.classList.add('hidden');
}

function updateCustomAmountLabel({ resetAmount = false } = {}) {
  const metric =
    CUSTOM_EXERCISE_METRICS.find((item) => item.id === els.customMetric.value) ?? CUSTOM_EXERCISE_METRICS[0];
  els.customAmountLabel.textContent = metric.id === 'time' ? 'Секунды за подход' : 'Повторения за подход';
  if (resetAmount) els.customAmount.value = String(metric.defaultAmount);
}

function submitCustomExercise(event) {
  event.preventDefault();

  const title = els.customTitle.value.trim();
  if (!title) {
    showToast('Введи название упражнения');
    return;
  }

  const targetSets = Number(els.customSets.value);
  const defaultAmount = Number(els.customAmount.value);
  if (!Number.isFinite(targetSets) || targetSets < 1 || !Number.isFinite(defaultAmount) || defaultAmount < 1) {
    showToast('Проверь подходы и значение за подход');
    return;
  }

  const profiles = [];
  if (els.customMorning.checked) profiles.push('morning');
  if (els.customEvening.checked) profiles.push('evening');
  if (profiles.length === 0) {
    showToast('Выбери хотя бы один профиль: Утро или Вечер');
    return;
  }

  const metricId = els.customMetric.value === 'reps' ? 'reps' : 'time';
  const exercise = addCustomExercise(state, {
    title,
    categoryType: els.customCategory.value,
    metricType: metricId,
    targetSets,
    defaultAmount,
    profiles,
    tip: els.customTip.value
  });

  ensureDayData(state, selectedDate);
  saveState(state);

  closeCustomModal();
  renderAll();
  showToast(`Добавлено: ${exercise.title}`);
}

function openTimerModal(exId) {
  const ex = findExercise(exId);
  if (!ex) return;

  activeTimerExerciseId = ex.id;
  const entry = getDayExercise(state, selectedDate, ex.id);
  const initialSec = ex.metricType === 'time' ? entry.amount : ex.defaultTimer;

  els.timerExerciseName.textContent = ex.title;
  timer.setDuration(initialSec);
  highlightTimerPreset(initialSec);
  els.timerModal.classList.remove('hidden');
}

function closeTimerModal() {
  timer.stop();
  els.timerModal.classList.add('hidden');
  activeTimerExerciseId = null;
}

function highlightTimerPreset(sec) {
  const buttons = els.timerPresetBtns.querySelectorAll('.chip-btn');
  buttons.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.sec) === Number(sec));
  });
}

// ========================
// Режим авто-тренировки
// ========================

const WORKOUT_PHASE_LABELS = {
  PREP: 'Подготовка',
  WORK: 'Подход',
  REST: 'Отдых',
  DONE: 'Готово'
};

function startWorkout() {
  const list = activeExerciseList();
  const mode = state.settings.workoutOrder;
  let items = buildWorkoutItems(state, selectedDate, list, { mode });

  if (items.length === 0) {
    const restart = confirm('Комплекс на эту дату уже выполнен. Пройти заново?');
    if (!restart) return;

    const day = ensureDayData(state, selectedDate);
    for (const ex of list) {
      const entry = day.exercises[ex.id];
      if (!entry) continue;
      entry.sets = 0;
      entry.done = false;
    }
    saveState(state);

    items = buildWorkoutItems(state, selectedDate, list, { mode });
    if (items.length === 0) return;
  }

  workout = new WorkoutSession({
    state,
    dateKey: selectedDate,
    items,
    prepSeconds: state.settings.prepSeconds,
    restSeconds: state.settings.restSeconds,
    getSettings: () => state.settings,
    onPhaseChange: () => renderWorkout(true),
    onTick: () => renderWorkout(),
    onFinish: () => {
      renderAll();
      renderWorkout(true);
    }
  });

  lastWorkoutPhase = null;
  els.workoutModal.classList.remove('hidden');
  renderWorkout(true);
  workout.start();
}

function closeWorkout() {
  if (workout) workout.cancel();
  workout = null;
  lastWorkoutPhase = null;
  els.workoutModal.classList.add('hidden');
  renderAll();
}

// «Повторить сессию» с экрана DONE: сбрасываем подходы активного профиля
// и стартуем комплекс заново без дополнительного подтверждения.
function restartWorkout() {
  if (workout) workout.cancel();
  workout = null;

  const list = activeExerciseList();
  const day = ensureDayData(state, selectedDate);
  for (const ex of list) {
    const entry = day.exercises[ex.id];
    if (!entry) continue;
    entry.sets = 0;
    entry.done = false;
  }
  saveState(state);

  startWorkout();
}

// Анимация техники (GIF). Если GIF не загрузился — молча падаем на статичное превью,
// чтобы в APK/офлайне вместо картинки не оставался пустой блок.
function workoutMediaHtml(item, compact) {
  if (!item) return '';

  const src = item.animation || item.image;
  if (!src) return '';

  const fallback = item.image && item.image !== src ? item.image : '';
  const onerror = fallback
    ? `this.onerror=null;this.src='${fallback}'`
    : "this.style.opacity='0.25'";
  const figureClass = compact ? 'workout-figure workout-figure-compact' : 'workout-figure';

  return `
    <div class="${figureClass}">
      <img src="${src}" alt="${escapeHtml(item.title)}" onerror="${onerror}" />
    </div>
  `;
}

// Спойлер «Как выполнять»: шаги техники + совет. `open` — раскрыть сразу (фаза подготовки).
function workoutGuideHtml(item, { open = false } = {}) {
  if (!item) return '';

  const steps = Array.isArray(item.steps) ? item.steps : [];
  const tip = typeof item.tip === 'string' ? item.tip.trim() : '';
  if (steps.length === 0 && !tip) return '';

  const stepsHtml =
    steps.length > 0
      ? `<ol class="workout-steps">${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>`
      : '';

  return `
    <details class="workout-guide"${open ? ' open' : ''}>
      <summary>📖 Как выполнять</summary>
      ${stepsHtml}
      ${tip ? `<div class="workout-tip">💡 ${escapeHtml(tip)}</div>` : ''}
    </details>
  `;
}

// skip: false — в фазе отдыха кнопку «Пропустить подход» не дублируем.
function workoutControlsHtml(view, { skip = true } = {}) {
  return `
    <div class="workout-actions${skip ? '' : ' workout-actions-single'}">
      ${
        skip
          ? '<button class="btn btn-outline" type="button" data-workout-action="skip">Пропустить подход</button>'
          : ''
      }
      <button class="btn btn-secondary" type="button" data-workout-action="pause">
        ${view.running ? 'Пауза' : 'Продолжить'}
      </button>
    </div>
  `;
}

function workoutDoneHtml(view) {
  return `
    <div class="workout-body-stack workout-done">
      <div class="workout-done-emoji">✅</div>
      <div class="workout-heading">Комплекс выполнен!</div>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-num">${view.stats.sets}</div>
          <div class="stat-lbl">Подходов</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">${Math.round(view.stats.seconds)}</div>
          <div class="stat-lbl">Секунд</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">${view.stats.reps}</div>
          <div class="stat-lbl">Повторений</div>
        </div>
      </div>
      <div class="workout-actions">
        <button class="btn btn-secondary" type="button" data-workout-action="repeat">Повторить сессию</button>
        <button class="btn btn-primary" type="button" data-workout-action="finish">Завершить</button>
      </div>
    </div>
  `;
}

function workoutBodyHtml(view) {
  const item = view.item;
  const next = view.nextItem;

  if (view.phase === WORKOUT_PHASES.DONE) return workoutDoneHtml(view);
  if (!item) return '<div class="workout-hint">Комплекс завершён</div>';

  if (view.phase === WORKOUT_PHASES.PREP) {
    return `
      <div class="workout-body-stack">
        ${workoutMediaHtml(item, false)}
        <div class="workout-heading">${escapeHtml(item.title)}</div>
        <div class="workout-sub">Подход ${item.setNumber} из ${item.totalSets} • ${item.amount} ${escapeHtml(item.unit)}</div>
        <div class="workout-countdown" data-workout-count>${formatSeconds(view.remainingSeconds)}</div>
        <div class="workout-hint">${view.running ? 'Приготовься…' : 'Пауза'}</div>
        ${workoutGuideHtml(item, { open: true })}
        ${workoutControlsHtml(view)}
      </div>
    `;
  }

  if (view.phase === WORKOUT_PHASES.WORK) {
    if (item.metricType === 'time') {
      const offset = RING_CIRCUMFERENCE * (1 - view.progressRatio);
      return `
        <div class="workout-body-stack">
          ${workoutMediaHtml(item, true)}
          <div class="workout-heading">${escapeHtml(item.title)}</div>
          <div class="workout-sub">Подход ${item.setNumber} из ${item.totalSets}</div>
          <div class="timer-circle workout-circle">
            <svg viewBox="0 0 120 120" class="timer-svg">
              <circle class="ring-bg" cx="60" cy="60" r="52"></circle>
              <circle class="ring-progress" data-workout-ring cx="60" cy="60" r="52"
                style="stroke-dasharray:${RING_CIRCUMFERENCE};stroke-dashoffset:${offset}"></circle>
            </svg>
            <div class="timer-value" data-workout-count>${formatSeconds(view.remainingSeconds)}</div>
          </div>
          ${workoutGuideHtml(item, { open: false })}
          ${workoutControlsHtml(view)}
        </div>
      `;
    }

    return `
      <div class="workout-body-stack">
        ${workoutMediaHtml(item, true)}
        <div class="workout-heading">${escapeHtml(item.title)}</div>
        <div class="workout-sub">Подход ${item.setNumber} из ${item.totalSets}</div>
        <div class="workout-reps">${item.amount} <span>${escapeHtml(item.unit)}</span></div>
        <div class="workout-elapsed">Прошло: <span data-workout-elapsed>${formatSeconds(view.elapsedSeconds)}</span></div>
        ${workoutGuideHtml(item, { open: false })}
        <button class="btn btn-success full-width" type="button" data-workout-action="reps-done">
          Готово — к отдыху
        </button>
        ${workoutControlsHtml(view)}
      </div>
    `;
  }

  return `
    <div class="workout-body-stack">
      <div class="workout-hint">Отдых</div>
      <div class="workout-countdown" data-workout-count>${formatSeconds(view.remainingSeconds)}</div>
      ${
        next
          ? `<div class="workout-next">
               <img src="${next.animation || next.image}" alt="${escapeHtml(next.title)}"
                 onerror="this.onerror=null;this.src='${next.image}'" />
               <div>
                 <div class="workout-next-title">Далее: ${escapeHtml(next.title)}</div>
                 <div class="workout-next-sub">Подход ${next.setNumber} из ${next.totalSets} • ${next.amount} ${escapeHtml(next.unit)}</div>
                 ${next.tip ? `<div class="workout-next-tip">💡 ${escapeHtml(next.tip)}</div>` : ''}
               </div>
             </div>`
          : ''
      }
      <div class="workout-actions">
        <button class="btn btn-secondary" type="button" data-workout-action="rest-extend">+15с</button>
        <button class="btn btn-primary" type="button" data-workout-action="rest-skip">Пропустить отдых</button>
      </div>
      ${workoutControlsHtml(view, { skip: false })}
    </div>
  `;
}

function renderWorkout(force = false) {
  if (!workout) return;

  const view = workout.getView();

  els.workoutPhaseChip.textContent = WORKOUT_PHASE_LABELS[view.phase] ?? 'Тренировка';
  els.workoutTitle.textContent =
    view.phase === WORKOUT_PHASES.DONE ? 'Итоги комплекса' : view.item?.title ?? 'Комплекс';
  els.workoutPosition.textContent =
    view.phase === WORKOUT_PHASES.DONE
      ? `Выполнено подходов: ${view.stats.sets}`
      : `Круг ${view.item?.round ?? 1} из ${view.item?.totalRounds ?? 1} • Шаг ${view.position.current} из ${view.position.total}`;

  if (force || lastWorkoutPhase !== view.phase) {
    els.workoutBody.innerHTML = workoutBodyHtml(view);
    lastWorkoutPhase = view.phase;
  }

  els.workoutBody.querySelectorAll('[data-workout-count]').forEach((node) => {
    node.textContent = formatSeconds(view.remainingSeconds);
  });

  const elapsedNode = els.workoutBody.querySelector('[data-workout-elapsed]');
  if (elapsedNode) elapsedNode.textContent = formatSeconds(view.elapsedSeconds);

  const ring = els.workoutBody.querySelector('[data-workout-ring]');
  if (ring) {
    ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - view.progressRatio));
  }
}

// ========================
// Навигация и события
// ========================

function switchTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `tab-${tabName}`);
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  els.dateBar.classList.toggle('hidden', tabName === 'history' || tabName === 'settings');

  // Canvas внутри display:none имеет нулевой размер — перерисовываем после показа вкладки.
  if (tabName === 'height') {
    requestAnimationFrame(() => renderHeightChart());
  }
}

function isModalOpen(element) {
  return Boolean(element) && !element.classList.contains('hidden');
}

// Единый сценарий закрытия тренировки: пауза → подтверждение → закрыть или продолжить.
// Возвращает true, если модалка тренировки была открыта и сценарий её обработал.
function requestWorkoutClose() {
  if (!isModalOpen(els.workoutModal)) return false;

  if (!workout || !workout.isActive) {
    closeWorkout();
    return true;
  }

  // Запоминаем, шла ли тренировка: после confirm нельзя будить таймер, если он стоял на паузе.
  const wasRunning = workout.running;
  workout.pause();
  renderWorkout(true);

  if (confirm('Выполненные подходы уже сохранены. Закрыть тренировку?')) {
    closeWorkout();
  } else {
    if (wasRunning === true) workout.resume();
    renderWorkout(true);
  }

  return true;
}

// Приоритеты системной кнопки «Назад» на Android.
function handleAndroidBack() {
  if (isModalOpen(els.workoutModal)) {
    requestWorkoutClose();
    return;
  }

  if (isModalOpen(els.customModal)) {
    closeCustomModal();
    return;
  }

  if (isModalOpen(els.timerModal)) {
    closeTimerModal();
    return;
  }

  if (isModalOpen(els.exerciseModal)) {
    closeExerciseModal();
    return;
  }

  if (activeTab !== 'today') {
    switchTab('today');
    return;
  }

  exitApp();
}

function bindEvents() {
  // Навигация по вкладкам
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Переключение дат
  els.prevDayBtn.addEventListener('click', () => {
    selectedDate = shiftDateKey(selectedDate, -1);
    renderAll();
  });

  els.nextDayBtn.addEventListener('click', () => {
    const today = getTodayKey();
    if (selectedDate < today) {
      selectedDate = shiftDateKey(selectedDate, 1);
      renderAll();
    }
  });

  els.todayBtn.addEventListener('click', () => {
    selectedDate = getTodayKey();
    renderAll();
  });

  // Делегирование кликов по упражнениям
  els.exercisesList.addEventListener('click', (e) => {
    const actionEl = e.target.closest('[data-action]');
    const card = e.target.closest('.exercise-card');
    if (!actionEl || !card) return;

    const exId = card.dataset.exId;
    const action = actionEl.dataset.action;
    const ex = findExercise(exId);
    if (!ex) return;

    if (action === 'info') {
      openExerciseModal(exId);
      return;
    }

    if (action === 'timer') {
      openTimerModal(exId);
      return;
    }

    if (HAPTIC_ACTIONS.has(action)) {
      hapticImpact('LIGHT', { enabled: state.settings.vibrate });
    }

    const day = ensureDayData(state, selectedDate);
    const entry = day.exercises[exId];

    if (action === 'toggle-done') {
      entry.done = !entry.done;
      if (entry.done && entry.sets === 0) {
        entry.sets = ex.targetSets;
      }
    } else if (action === 'sets-inc') {
      entry.sets = Math.min(20, entry.sets + 1);
      if (entry.sets >= ex.targetSets) entry.done = true;
    } else if (action === 'sets-dec') {
      entry.sets = Math.max(0, entry.sets - 1);
      if (entry.sets === 0) entry.done = false;
    } else if (action === 'amount-inc') {
      entry.amount = Math.min(600, entry.amount + ex.amountStep);
    } else if (action === 'amount-dec') {
      entry.amount = Math.max(ex.amountStep, entry.amount - ex.amountStep);
    }

    saveState(state);
    renderAll();
  });

  // Привычки
  els.habitsList.addEventListener('change', (e) => {
    const checkbox = e.target.closest('input[data-habit-id]');
    if (!checkbox) return;
    const day = ensureDayData(state, selectedDate);
    day.habits[checkbox.dataset.habitId] = checkbox.checked;
    saveState(state);
    renderTodayTab();
  });

  // Мягкая прогрессия: «Поднять» / «Позже»
  els.progressionSuggestions.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-progression-action]');
    if (!btn) return;

    const exId = btn.dataset.exId;
    const action = btn.dataset.progressionAction;
    const list = activeExerciseList();
    const suggestion = getProgressionSuggestions(state, list, { limit: 2 }).find(
      (item) => item.exerciseId === exId
    );

    if (!suggestion) {
      renderTodayTab();
      return;
    }

    if (action === 'accept') {
      applyProgressionSuggestion(state, suggestion);
      syncTodayAmountIfUntouched(exId, suggestion.nextAmount);
      hapticImpact('LIGHT', { enabled: state.settings.vibrate });
      showToast(`Цель: ${suggestion.currentAmount} → ${suggestion.nextAmount} ${suggestion.unit}`);
    } else {
      dismissProgressionSuggestion(state, exId);
      showToast('Предложение отложено на 3 дня');
    }

    renderAll();
  });

  // Своё упражнение
  els.addCustomBtn.addEventListener('click', openCustomModal);
  els.customCancel.addEventListener('click', closeCustomModal);
  els.customModal.addEventListener('click', (e) => {
    if (e.target === els.customModal) closeCustomModal();
  });
  els.customMetric.addEventListener('change', () => updateCustomAmountLabel({ resetAmount: true }));
  els.customForm.addEventListener('submit', submitCustomExercise);

  // Быстрая настройка цели в модалке «Инфо»
  els.goalSaveBtn.addEventListener('click', saveGoalFromModal);
  els.goalResetBtn.addEventListener('click', resetGoalFromModal);
  els.goalDeleteBtn.addEventListener('click', deleteCustomFromModal);

  // Период графика роста
  els.chartRangeSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-chart-range]');
    if (!btn) return;
    heightChartRange = btn.dataset.chartRange;
    renderHeightChart();
  });

  window.addEventListener('resize', () => {
    if (activeTab === 'height') renderHeightChart();
  });

  // Клик по дню в календаре истории
  els.historyGrid.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-date-key]');
    if (!cell) return;
    selectedDate = cell.dataset.dateKey;
    switchTab('today');
    renderAll();
  });

  // Форма замеров роста
  els.heightForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = saveHeightEntry(state, selectedDate, {
      morning: els.heightMorning.value,
      evening: els.heightEvening.value,
      note: els.heightNote.value
    });

    if (!ok) {
      showToast('Укажи хотя бы утренний или вечерний рост');
      return;
    }

    renderHeightTab(true);
    showToast('Замер роста сохранён');
  });

  els.heightLogList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-delete-height]');
    if (!btn) return;
    deleteHeightEntry(state, btn.dataset.deleteHeight);
    renderHeightTab(true);
    showToast('Замер удалён');
  });

  // Профиль тренировки: Весь / Утро / Вечер
  els.profileSwitch.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-profile]');
    if (!btn) return;
    state.settings.profile = btn.dataset.profile;
    saveState(state);
    renderAll();
  });

  // Авто-тренировка
  els.startWorkoutBtn.addEventListener('click', startWorkout);
  els.workoutClose.addEventListener('click', closeWorkout);

  els.workoutModal.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-workout-action]');
    if (!btn || !workout) return;

    const action = btn.dataset.workoutAction;

    if (action === 'pause') {
      workout.toggle();
      renderWorkout(true);
    } else if (action === 'skip' || action === 'rest-skip') {
      workout.skip();
    } else if (action === 'rest-extend') {
      workout.extendRest(15);
    } else if (action === 'reps-done') {
      workout.completeWork();
    } else if (action === 'repeat') {
      restartWorkout();
      showToast('Сессия начата заново');
    } else if (action === 'finish') {
      closeWorkout();
      showToast('Комплекс завершён');
    }
  });

  // Настройки авто-тренировки
  els.toggleExtraBlock.addEventListener('change', () => {
    state.settings.includeExtraBlock = els.toggleExtraBlock.checked;
    saveState(state);
    renderAll();
  });

  els.selectPrepSeconds.addEventListener('change', () => {
    state.settings.prepSeconds = Number(els.selectPrepSeconds.value);
    saveState(state);
  });

  els.selectRestSeconds.addEventListener('change', () => {
    state.settings.restSeconds = Number(els.selectRestSeconds.value);
    saveState(state);
  });

  els.selectWorkoutOrder.addEventListener('change', () => {
    state.settings.workoutOrder = els.selectWorkoutOrder.value === 'sets' ? 'sets' : 'circuit';
    saveState(state);
    showToast(
      state.settings.workoutOrder === 'sets'
        ? 'Порядок: все подходы упражнения подряд'
        : 'Порядок: по кругам'
    );
  });

  // Настройки
  els.toggleSound.addEventListener('change', () => {
    state.settings.sound = els.toggleSound.checked;
    saveState(state);
  });

  els.toggleVibrate.addEventListener('change', () => {
    state.settings.vibrate = els.toggleVibrate.checked;
    saveState(state);
  });

  // Напоминания (Android): тумблеры, время, тест
  bindReminderEvents();

  // Экспорт / Импорт JSON
  els.exportBtn.addEventListener('click', () => {
    const json = exportBackupJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spineup-backup-${getTodayKey()}.json`;
    a.click();
    // Отзываем URL в следующем тике: мгновенный revoke ломает скачивание в Android WebView.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Бэкап скачан');
  });

  els.importInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      state = parseImportJson(text);
      saveState(state);
      renderAll();
      // Импорт мог принести другие настройки напоминаний — пересобираем расписание.
      void syncReminderSchedule();
      showToast('Данные успешно восстановлены');
    } catch (err) {
      showToast(err.message || 'Ошибка чтения файла');
    } finally {
      els.importInput.value = '';
    }
  });

  // Сброс дня и полная очистка
  els.resetDayBtn.addEventListener('click', () => {
    if (!confirm(`Сбросить отметки упражнений за ${formatDateRu(selectedDate)}?`)) return;
    resetDay(state, selectedDate);
    renderAll();
    showToast('Текущий день сброшен');
  });

  els.clearAllBtn.addEventListener('click', () => {
    if (!confirm('Удалить всю историю тренировок и замеров роста? Это действие необратимо.')) return;
    state = clearAllData();
    renderAll();
    // Напоминания сброшены к дефолтам (выключены) — снимаем старое расписание.
    void syncReminderSchedule();
    showToast('Вся история очищена');
  });

  // Модалка упражнения
  els.modalClose.addEventListener('click', closeExerciseModal);
  els.exerciseModal.addEventListener('click', (e) => {
    if (e.target === els.exerciseModal) closeExerciseModal();
  });

  // Модалка таймера
  els.timerClose.addEventListener('click', closeTimerModal);
  els.timerModal.addEventListener('click', (e) => {
    if (e.target === els.timerModal) closeTimerModal();
  });

  els.timerPresetBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    const sec = Number(btn.dataset.sec);
    timer.setDuration(sec);
    highlightTimerPreset(sec);
  });

  els.timerStartBtn.addEventListener('click', () => timer.toggle());
  els.timerResetBtn.addEventListener('click', () => timer.reset());

  els.timerLogBtn.addEventListener('click', () => {
    if (!activeTimerExerciseId) return;
    const ex = findExercise(activeTimerExerciseId);
    const day = ensureDayData(state, selectedDate);
    const entry = day.exercises[activeTimerExerciseId];
    if (!entry) return;

    entry.sets = Math.min(20, entry.sets + 1);
    if (ex && ex.metricType === 'time') {
      entry.amount = timer.totalSeconds;
    }
    if (ex && entry.sets >= ex.targetSets) {
      entry.done = true;
    }

    saveState(state);
    closeTimerModal();
    renderAll();
    showToast(`+1 подход засчитан (${ex ? ex.title : ''})`);
  });

  // Закрытие модалок по Escape (тренировка — через тот же сценарий, что и «Назад»)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (requestWorkoutClose()) return;
    closeCustomModal();
    closeExerciseModal();
    closeTimerModal();
  });
}

// Старт приложения
registerServiceWorker();
bindEvents();
renderAll();

// Нативный слой: в браузере безопасно ничего не делает
initStatusBar();
setupBackButton(handleAndroidBack);

// Локальные напоминания: обработчик тапа + восстановление расписания (только APK)
void initNotifications();
