// График динамики роста на чистом <canvas> — без внешних библиотек.
//
// Модуль ничего не знает про DOM, кроме самого canvas: данные приходят из state.heights.
// Отрисовка учитывает window.devicePixelRatio, чтобы линии и шрифты оставались
// чёткими на экранах телефонов; при изменении размера canvas нужно вызвать
// drawHeightChart повторно (см. renderHeightChart в js/app.js).

export const HEIGHT_CHART_MORNING_COLOR = '#38bdf8';
export const HEIGHT_CHART_EVENING_COLOR = '#10b981';

export const HEIGHT_CHART_RANGES = [
  { id: '14', label: '14 дн.', days: 14 },
  { id: '30', label: '30 дн.', days: 30 },
  { id: 'all', label: 'Все', days: 0 }
];

const MAX_POINTS = 120;
const GRID_STEP_CM = 0.5;
const MAX_GRID_LINES = 12;
const AXIS_FONT = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function toHeight(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 10) / 10;
}

// 'YYYY-MM-DD' → 'ДД.ММ' для подписей оси X.
export function formatShortHeightDate(dateKey) {
  if (typeof dateKey !== 'string') return '';
  const [, month, day] = dateKey.split('-');
  return month && day ? `${day}.${month}` : dateKey;
}

/**
 * Готовит точки графика из state.heights.
 * rangeDays = 0 (или 'all') — весь журнал, иначе последние N дней.
 */
export function buildHeightSeries(heights, { rangeDays = 14 } = {}) {
  const source = heights && typeof heights === 'object' ? heights : {};
  const keys = Object.keys(source)
    .filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(key))
    .sort();

  const days = Number(rangeDays);
  let selectedKeys = Number.isFinite(days) && days > 0 ? keys.slice(-days) : keys.slice();
  if (selectedKeys.length > MAX_POINTS) selectedKeys = selectedKeys.slice(-MAX_POINTS);

  const points = selectedKeys.map((dateKey) => {
    const entry = source[dateKey] ?? {};
    return {
      dateKey,
      morning: toHeight(entry.morning),
      evening: toHeight(entry.evening)
    };
  });

  const daysWithData = points.filter((point) => point.morning !== null || point.evening !== null).length;
  const diffs = points
    .filter((point) => point.morning !== null && point.evening !== null)
    .map((point) => point.morning - point.evening);

  return {
    points,
    daysWithData,
    totalDays: keys.length,
    hasEnoughData: daysWithData >= 2,
    averageDiff: diffs.length ? diffs.reduce((sum, value) => sum + value, 0) / diffs.length : null
  };
}

function drawSeries(ctx, points, key, xFor, yFor, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  let started = false;
  points.forEach((point, index) => {
    const value = point[key];
    if (value === null) {
      started = false;
      return;
    }
    const x = xFor(index);
    const y = yFor(value);
    if (started) ctx.lineTo(x, y);
    else {
      ctx.moveTo(x, y);
      started = true;
    }
  });
  ctx.stroke();

  ctx.fillStyle = color;
  points.forEach((point, index) => {
    const value = point[key];
    if (value === null) return;
    ctx.beginPath();
    ctx.arc(xFor(index), yFor(value), 2.8, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Рисует график утро/вечер с заливкой между линиями.
 * Возвращает true, если что-то нарисовано (иначе app.js показывает заглушку).
 */
export function drawHeightChart(canvas, series) {
  if (!canvas || typeof canvas.getContext !== 'function') return false;

  const points = Array.isArray(series?.points) ? series.points : [];
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const cssWidth = Math.round(canvas.clientWidth || 0);
  const cssHeight = Math.round(canvas.clientHeight || 0);
  if (cssWidth < 40 || cssHeight < 40) return false;

  // Учитываем плотность пикселей: canvas получает физический размер,
  // а рисуем в CSS-координатах через setTransform.
  const dpr = Math.min(Math.max(globalThis.devicePixelRatio || 1, 1), 3);
  const targetWidth = Math.round(cssWidth * dpr);
  const targetHeight = Math.round(cssHeight * dpr);
  if (canvas.width !== targetWidth) canvas.width = targetWidth;
  if (canvas.height !== targetHeight) canvas.height = targetHeight;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const values = [];
  for (const point of points) {
    if (point.morning !== null) values.push(point.morning);
    if (point.evening !== null) values.push(point.evening);
  }
  if (values.length < 2) return false;

  const pad = { top: 12, right: 10, bottom: 24, left: 38 };
  const plotLeft = pad.left;
  const plotRight = Math.max(plotLeft + 10, cssWidth - pad.right);
  const plotTop = pad.top;
  const plotBottom = Math.max(plotTop + 10, cssHeight - pad.bottom);
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);

  let yMin = Math.floor((minValue - 0.2) * 2) / 2;
  let yMax = Math.ceil((maxValue + 0.2) * 2) / 2;
  if (yMax - yMin < 1) {
    yMin = Math.floor((minValue - 0.5) * 2) / 2;
    yMax = Math.ceil((maxValue + 0.5) * 2) / 2;
  }

  let step = GRID_STEP_CM;
  while ((yMax - yMin) / step > MAX_GRID_LINES) step *= 2;

  const xFor = (index) => {
    if (points.length <= 1) return plotLeft + plotWidth / 2;
    return plotLeft + (plotWidth * index) / (points.length - 1);
  };
  const yFor = (value) => plotTop + plotHeight * (1 - (value - yMin) / (yMax - yMin));

  // Лёгкая горизонтальная сетка + подписи в см (шаг 0.5 см).
  ctx.font = AXIS_FONT;
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const linesCount = Math.round((yMax - yMin) / step);
  for (let i = 0; i <= linesCount; i += 1) {
    const value = yMin + i * step;
    const y = Math.round(yFor(value)) + 0.5;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotRight, y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.fillText(value.toFixed(1), plotLeft - 8, y);
  }

  // Полупрозрачная заливка между утренней и вечерней линиями:
  // наглядно показывает дневную просадку позвоночника.
  const segments = [];
  let current = [];
  points.forEach((point, index) => {
    if (point.morning !== null && point.evening !== null) {
      current.push({ x: xFor(index), morningY: yFor(point.morning), eveningY: yFor(point.evening) });
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  });
  if (current.length > 0) segments.push(current);

  const fillGradient = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
  fillGradient.addColorStop(0, 'rgba(56, 189, 248, 0.26)');
  fillGradient.addColorStop(1, 'rgba(16, 185, 129, 0.08)');
  ctx.fillStyle = fillGradient;

  for (const segment of segments) {
    if (segment.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(segment[0].x, segment[0].morningY);
    for (let i = 1; i < segment.length; i += 1) ctx.lineTo(segment[i].x, segment[i].morningY);
    for (let i = segment.length - 1; i >= 0; i -= 1) ctx.lineTo(segment[i].x, segment[i].eveningY);
    ctx.closePath();
    ctx.fill();
  }

  drawSeries(ctx, points, 'morning', xFor, yFor, HEIGHT_CHART_MORNING_COLOR);
  drawSeries(ctx, points, 'evening', xFor, yFor, HEIGHT_CHART_EVENING_COLOR);

  // Подписи дат по оси X (первая и последняя — всегда).
  const labelCount = Math.min(points.length, cssWidth < 320 ? 3 : 5);
  const usedIndexes = new Set();

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';

  for (let i = 0; i < labelCount; i += 1) {
    const index = labelCount === 1 ? 0 : Math.round(((points.length - 1) * i) / (labelCount - 1));
    if (usedIndexes.has(index)) continue;
    usedIndexes.add(index);

    if (i === 0) ctx.textAlign = 'left';
    else if (i === labelCount - 1) ctx.textAlign = 'right';
    else ctx.textAlign = 'center';

    ctx.fillText(formatShortHeightDate(points[index].dateKey), xFor(index), plotBottom + 15);
  }

  return true;
}
