// Генерирует launcher-иконки Android (mipmap-*) прямо из кода — без npm-зависимостей,
// чтобы шаг одинаково работал в CI (ubuntu) и локально (Windows).
//
// Что делает:
//   1. mipmap-*/ic_launcher.png + ic_launcher_round.png — полная иконка (градиент + стрелка)
//   2. mipmap-*/ic_launcher_foreground.png              — прозрачный фон, только стрелка (adaptive icon)
//   3. values/ic_launcher_background.xml                — цвет фона adaptive icon → #0B1120
//   4. drawable/ic_stat_spineup.xml                     — монохромная (белая) иконка уведомлений для
//                                                         @capacitor/local-notifications (smallIcon)
//
// Запуск: node scripts/generate-android-icons.mjs [путь-к-android, по умолчанию ./android]
import { deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const GRADIENT_FROM = [0x38, 0xbd, 0xf8];
const GRADIENT_TO = [0x10, 0xb9, 0x81];
const BACKGROUND_COLOR = '#0B1120';
const ARROW_SCALE = 1.1; // стрелка в adaptive foreground чуть крупнее
const SUPERSAMPLE = 4;

const DENSITIES = [
  { name: 'mdpi', launcher: 48, foreground: 108 },
  { name: 'hdpi', launcher: 72, foreground: 162 },
  { name: 'xhdpi', launcher: 96, foreground: 216 },
  { name: 'xxhdpi', launcher: 144, foreground: 324 },
  { name: 'xxxhdpi', launcher: 192, foreground: 432 }
];

// ---------- PNG encoder ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);

  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type 0 (None)
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// ---------- geometry ----------

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function gradientRgba(x, y) {
  const t = Math.min(1, Math.max(0, (x + y) / 2));
  return [
    lerp(GRADIENT_FROM[0], GRADIENT_TO[0], t),
    lerp(GRADIENT_FROM[1], GRADIENT_TO[1], t),
    lerp(GRADIENT_FROM[2], GRADIENT_TO[2], t),
    255
  ];
}

function insideRoundedRect(x, y, radius) {
  const cx = Math.min(Math.max(x, radius), 1 - radius);
  const cy = Math.min(Math.max(y, radius), 1 - radius);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function pointInTriangle(px, py, a, b, c) {
  const d1 = (px - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (py - b[1]);
  const d2 = (px - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (py - c[1]);
  const d3 = (px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1]);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

const SHAFT_HALF_WIDTH = 0.0675;

function toIconSpace(x, y, scale) {
  return [(x - 0.5) / scale + 0.5, (y - 0.5) / scale + 0.5];
}

function isArrow(x, y, scale = 1) {
  const [px, py] = toIconSpace(x, y, scale);
  const inShaft =
    px >= 0.5 - SHAFT_HALF_WIDTH && px <= 0.5 + SHAFT_HALF_WIDTH && py >= 0.46 && py <= 0.775;

  return pointInTriangle(px, py, [0.5, 0.2], [0.29, 0.5], [0.71, 0.5]) || inShaft;
}

function isArrowNotch(x, y, scale = 1) {
  const [px, py] = toIconSpace(x, y, scale);
  if (px < 0.5 - SHAFT_HALF_WIDTH || px > 0.5 + SHAFT_HALF_WIDTH) return false;
  return (py >= 0.585 && py <= 0.613) || (py >= 0.665 && py <= 0.693);
}

// ---------- color sampling ----------

function legacySample(x, y) {
  if (!insideRoundedRect(x, y, 0.22)) return null;
  if (isArrow(x, y)) return isArrowNotch(x, y) ? gradientRgba(x, y) : [255, 255, 255, 255];
  return gradientRgba(x, y);
}

function foregroundSample(x, y) {
  if (!isArrow(x, y, ARROW_SCALE) || isArrowNotch(x, y, ARROW_SCALE)) return null;
  return [255, 255, 255, 255];
}

function renderPng(size, sample) {
  const rgba = Buffer.alloc(size * size * 4);
  const samplesPerPixel = SUPERSAMPLE * SUPERSAMPLE;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alphaSum = 0;

      for (let sy = 0; sy < SUPERSAMPLE; sy += 1) {
        for (let sx = 0; sx < SUPERSAMPLE; sx += 1) {
          const x = (px + (sx + 0.5) / SUPERSAMPLE) / size;
          const y = (py + (sy + 0.5) / SUPERSAMPLE) / size;
          const color = sample(x, y);
          if (!color) continue;

          const alpha = color[3] / 255;
          r += color[0] * alpha;
          g += color[1] * alpha;
          b += color[2] * alpha;
          alphaSum += alpha;
        }
      }

      const offset = (py * size + px) * 4;
      if (alphaSum > 0) {
        rgba[offset] = Math.round(r / alphaSum);
        rgba[offset + 1] = Math.round(g / alphaSum);
        rgba[offset + 2] = Math.round(b / alphaSum);
      }
      rgba[offset + 3] = Math.round((alphaSum / samplesPerPixel) * 255);
    }
  }

  return encodePng(size, rgba);
}

// ---------- notification icon (Vector Drawable) ----------

// Иконка уведомлений должна быть монохромной: Android сам тонирует её в iconColor
// (#38bdf8 из capacitor.config.json), поэтому в drawable только белая заливка.
const NOTIFICATION_ICON_FILE = 'ic_stat_spineup.xml';
const NOTIFICATION_ICON_SIZE_DP = 24;

function buildNotificationDrawable() {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Сгенерировано scripts/generate-android-icons.mjs. Монохромная иконка уведомлений SpineUp. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${NOTIFICATION_ICON_SIZE_DP}dp"
    android:height="${NOTIFICATION_ICON_SIZE_DP}dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,3L20,11L15.2,11L15.2,21L8.8,21L8.8,11L4,11Z" />
</vector>
`;
}

function writeNotificationIcon(resDir) {
  const drawableDir = path.join(resDir, 'drawable');
  mkdirSync(drawableDir, { recursive: true });

  const file = path.join(drawableDir, NOTIFICATION_ICON_FILE);
  writeFileSync(file, buildNotificationDrawable(), 'utf8');
  console.log(`[android-icons] drawable/${NOTIFICATION_ICON_FILE}: ${NOTIFICATION_ICON_SIZE_DP}dp, #FFFFFF`);
}

// ---------- main ----------

const androidDir = process.argv[2] ?? 'android';
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');

if (!existsSync(resDir)) {
  console.error(`[android-icons] не найдена папка ${resDir}. Сначала выполни: npx cap add android`);
  process.exit(1);
}

let written = 0;

for (const density of DENSITIES) {
  const dir = path.join(resDir, `mipmap-${density.name}`);
  mkdirSync(dir, { recursive: true });

  writeFileSync(path.join(dir, 'ic_launcher.png'), renderPng(density.launcher, legacySample));
  writeFileSync(path.join(dir, 'ic_launcher_round.png'), renderPng(density.launcher, legacySample));
  writeFileSync(
    path.join(dir, 'ic_launcher_foreground.png'),
    renderPng(density.foreground, foregroundSample)
  );
  written += 3;

  console.log(
    `[android-icons] mipmap-${density.name}: ${density.launcher}px launcher, ${density.foreground}px foreground`
  );
}

const backgroundColorFile = path.join(resDir, 'values', 'ic_launcher_background.xml');
if (existsSync(backgroundColorFile)) {
  const xml = readFileSync(backgroundColorFile, 'utf8');
  const updated = xml.replace(
    /(<color name="ic_launcher_background">)[^<]*(<\/color>)/,
    `$1${BACKGROUND_COLOR}$2`
  );

  if (updated !== xml) {
    writeFileSync(backgroundColorFile, updated);
    console.log(`[android-icons] ic_launcher_background → ${BACKGROUND_COLOR}`);
  }
}

// Монохромная иконка для локальных уведомлений (plugins.LocalNotifications.smallIcon).
writeNotificationIcon(resDir);

console.log(`[android-icons] готово: ${written} PNG в ${path.relative(process.cwd(), resDir)}`);
