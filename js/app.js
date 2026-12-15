import { EXERCISES, DAILY_HABITS } from './exercises.js';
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
  calculateStreak,
  getLast30DaysStats,
  saveHeightEntry,
  deleteHeightEntry,
  resetDay,
  clearAllData,
  exportBackupJson,
  parseImportJson
} from './storage.js';
import { WorkoutTimer, formatSeconds } from './timer.js';
import { hapticImpact, initStatusBar, setupBackButton, exitApp } from './native.js';

const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // r = 52 в SVG

// Действия, на которые даём лёгкий тактильный отклик
const HAPTIC_ACTIONS = new Set(['toggle-done', 'sets-inc', 'sets-dec', 'amount-inc', 'amount-dec']);

let state = loadState();
let selectedDate = getTodayKey();
let activeTab = 'today';
let activeTimerExerciseId = null;
let lastHeightFormDate = null;
let toastTimer = null;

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

  historyStats: document.getElementById('history-stats'),
  historyGrid: document.getElementById('history-grid'),

  heightForm: document.getElementById('height-form'),
  heightMorning: document.getElementById('height-morning'),
  heightEvening: document.getElementById('height-evening'),
  heightNote: document.getElementById('height-note'),
  heightDiffSummary: document.getElementById('height-diff-summary'),
  heightLogList: document.getElementById('height-log-list'),

  toggleSound: document.getElementById('toggle-sound'),
  toggleVibrate: document.getElementById('toggle-vibrate'),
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

function renderAll() {
  renderHeader();
  renderTodayTab();
  renderHistoryTab();
  renderHeightTab();
  renderSettingsTab();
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
  const stats = getDayCompletion(state, selectedDate);
  els.dailyProgressText.textContent = `${stats.completedCount} / ${stats.totalCount} • ${stats.percent}%`;
  els.dailyProgressFill.style.width = `${stats.percent}%`;
  els.dailyVolumeText.textContent =
    `Подходов: ${stats.totalSets} • Время: ${stats.totalSeconds} сек • Повторений: ${stats.totalReps}`;

  // Карточки упражнений
  els.exercisesList.innerHTML = EXERCISES.map((ex) => {
    const entry = getDayExercise(state, selectedDate, ex.id);
    const chipClass = ex.categoryType === 'strength' ? 'category-chip strength' : 'category-chip';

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
              <h3 class="ex-title">${escapeHtml(ex.title)}</h3>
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
}


function renderSettingsTab() {
  els.toggleSound.checked = Boolean(state.settings.sound);
  els.toggleVibrate.checked = Boolean(state.settings.vibrate);
}

// ========================
// Модальные окна
// ========================

function openExerciseModal(exId) {
  const ex = EXERCISES.find((item) => item.id === exId);
  if (!ex) return;

  els.modalBadge.textContent = ex.category;
  els.modalBadge.className =
    ex.categoryType === 'strength' ? 'category-chip strength' : 'category-chip';
  els.modalTitle.textContent = ex.title;
  els.modalTarget.textContent = `Рекомендация: ${ex.targetText}`;
  els.modalSteps.innerHTML = ex.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  els.modalTip.textContent = `💡 Совет: ${ex.tip}`;

  els.modalImg.classList.remove('hidden');
  els.modalImgFallback.classList.add('hidden');
  els.modalImg.src = ex.image;
  els.modalImg.alt = ex.title;
  els.modalImg.onerror = () => {
    els.modalImg.classList.add('hidden');
    els.modalImgFallback.classList.remove('hidden');
  };

  els.exerciseModal.classList.remove('hidden');
}

function closeExerciseModal() {
  els.exerciseModal.classList.add('hidden');
}

function openTimerModal(exId) {
  const ex = EXERCISES.find((item) => item.id === exId);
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
}

function isModalOpen(element) {
  return Boolean(element) && !element.classList.contains('hidden');
}

// Приоритеты системной кнопки «Назад» на Android.
function handleAndroidBack() {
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
    const ex = EXERCISES.find((item) => item.id === exId);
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

  // Настройки
  els.toggleSound.addEventListener('change', () => {
    state.settings.sound = els.toggleSound.checked;
    saveState(state);
  });

  els.toggleVibrate.addEventListener('change', () => {
    state.settings.vibrate = els.toggleVibrate.checked;
    saveState(state);
  });

  // Экспорт / Импорт JSON
  els.exportBtn.addEventListener('click', () => {
    const json = exportBackupJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spineup-backup-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
    const ex = EXERCISES.find((item) => item.id === activeTimerExerciseId);
    const day = ensureDayData(state, selectedDate);
    const entry = day.exercises[activeTimerExerciseId];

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

  // Закрытие модалок по Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeExerciseModal();
      closeTimerModal();
    }
  });
}

// Старт приложения
registerServiceWorker();
bindEvents();
renderAll();

// Нативный слой: в браузере безопасно ничего не делает
initStatusBar();
setupBackButton(handleAndroidBack);
