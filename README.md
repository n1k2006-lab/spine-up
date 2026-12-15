# SpineUp — Трекер осанки, декомпрессии позвоночника и замеров роста

Лёгкое офлайн-PWA приложение на чистом HTML / CSS / модульном ES6 JS (без сборщиков и зависимостей).

## Возможности
- Ежедневный чек-лист из 6 упражнений (декомпрессия + укрепление спины и кора) с подсчётом подходов, секунд и повторений.
- Карточки техники с иллюстрациями и советами.
- Встроенный таймер подхода со звуковым сигналом (Web Audio API) и вибрацией + кнопка быстрого зачёта подхода.
- Трекер бытовых привычек для осанки.
- История активности за 30 дней и счётчик серии дней подряд (streak).
- Журнал замеров роста (утро / вечер) с расчётом дневной просадки.
- Полная офлайн-работа (Service Worker + PWA Manifest) и бэкап/восстановление данных в JSON.

## Структура проекта

```
spine-up/
├── index.html
├── manifest.json
├── sw.js
├── README.md
├── package.json                       # Capacitor-зависимости и скрипт сборки dist/
├── capacitor.config.json              # appId / appName / webDir: "dist"
├── .gitignore                          # node_modules/, dist/, android/
├── assets/
│   ├── img/
│   │   ├── dead-hang.jpg      # Вис на турнике
│   │   ├── cobra.jpg          # Поза «Кобра»
│   │   ├── childs-pose.jpg    # Поза ребёнка
│   │   ├── superman.jpg       # «Лодочка»
│   │   ├── wall-angels.jpg    # «Ангелы у стены»
│   │   ├── plank.jpg          # Планка
│   │   ├── chin-tucks.svg     # Втягивание подбородка (доп-блок)
│   │   └── jaw-relax.svg      # Расслабление челюсти (доп-блок)
│   └── icons/
│       ├── icon-192.png       # PWA-иконка (скруглённая)
│       └── icon-512.png       # PWA-иконка (full-bleed, maskable)
├── css/
│   └── styles.css
├── js/
│   ├── exercises.js           # данные упражнений и привычек
│   ├── storage.js             # localStorage, стрики, замеры, бэкап
│   ├── timer.js               # таймер подхода (звук + вибрация + wake lock)
│   ├── workout.js             # авто-тренировка: очередь подходов и фазы PREP/WORK/REST/DONE
│   ├── native.js              # обёртки над плагинами Capacitor (status bar, haptics, back, wake lock)
│   └── app.js                 # вся логика интерфейса
├── scripts/
│   ├── build-dist.mjs         # копирует веб-файлы в dist/ для Capacitor
│   ├── generate-android-icons.mjs # launcher-иконки mipmap-* (без зависимостей)
│   └── make-icons.ps1         # перегенерация PNG-иконок PWA (System.Drawing)
└── .github/
    └── workflows/
        └── build-apk.yml      # CI: debug APK + иконки + GitHub Releases
```

## Быстрый старт в VS Code
1. Убедись, что 6 иллюстраций лежат в `assets/img/`:
   `dead-hang.jpg`, `cobra.jpg`, `childs-pose.jpg`, `superman.jpg`, `wall-angels.jpg`, `plank.jpg`.
2. Открой папку `spine-up` в VS Code.
3. Запусти через расширение **Live Server** (правой кнопкой по `index.html` → *Open with Live Server*).

   Альтернатива без расширений:
   ```bash
   python -m http.server 5173
   # затем открой http://localhost:5173
   ```

> **Важно:** ES-модули (`type="module"`) требуют локального сервера или GitHub Pages — напрямую через `file://` браузер их заблокирует. Service Worker по `file://` тоже не регистрируется.

## Публикация на GitHub Pages
```bash
git init                                   # пропусти, если репозиторий уже создан
git add .
git commit -m "Initial SpineUp PWA v1"
git branch -M main
git remote add origin https://github.com/<ТВОЙ_ЛОГИН>/spine-up.git   # пропусти, если origin уже есть
git push -u origin main
```
> В этой папке git уже инициализирован, ветка `main` создана и `origin` указывает на GitHub — здесь достаточно `git add . && git commit -m "Initial SpineUp PWA v1" && git push -u origin main`.

Затем в репозитории на GitHub: **Settings → Pages → Branch: `main` / `/ (root)` → Save**.
Через минуту приложение откроется по HTTPS-ссылке, и его можно добавить на главный экран телефона («Установить приложение» в Chrome).

## Android APK через Capacitor (опционально)

APK собирается из тех же самых веб-файлов, поэтому PWA на GitHub Pages продолжает работать без изменений: `dist/` — отдельная папка, в репозиторий она не попадает.

**Проверенные версии тулчейна:** Capacitor 9.2.0 → Gradle 9.8.2, AGP 9.4.1, compileSdk/targetSdk 37, minSdk 26.
Требования: **Node ≥ 24** (CLI Capacitor 9 на Node 20 падает с `The Capacitor CLI requires NodeJS >=24.0.0`) и **JDK 21** (`@capacitor/android` компилируется с `sourceCompatibility JavaVersion.VERSION_21`, JDK 17 не сможет собрать проект).

### Локальная сборка
```bash
npm install
npm run build:web                        # index.html, manifest.json, sw.js, css/, js/, assets/ → dist/
npx cap add android                      # один раз: создаёт android/ (в .gitignore)
npx cap sync android                     # после каждой правки веб-файлов
node scripts/generate-android-icons.mjs  # launcher-иконки mipmap-* + цвет adaptive-фона
cd android && ./gradlew assembleDebug    # на Windows: gradlew.bat assembleDebug
# готовый APK: android/app/build/outputs/apk/debug/app-debug.apk
```

### Нативные возможности в APK
`js/native.js` — тонкий слой над плагинами Capacitor. Внутри `js/` **нет** bare-imports (`@capacitor/...`), доступ идёт только через `window.Capacitor?.Plugins`, поэтому тот же код работает и на GitHub Pages:

| Функция | В APK | В браузере |
|---|---|---|
| `initStatusBar()` | фон `#0b1120`, стиль `DARK`, `setOverlaysWebView({ overlay: false })` | no-op |
| `hapticImpact('LIGHT')` | `Haptics.impact` | `navigator.vibrate(10)` (если включена вибрация) |
| `hapticNotification('SUCCESS')` | `Haptics.notification` | `navigator.vibrate([20, 40, 60])` |
| `setupBackButton(fn)` | системная кнопка «Назад»: таймер → модалка упражнения → вкладка «Сегодня» → `App.exitApp()` | no-op |
| `requestWakeLock()` / `releaseWakeLock()` | `navigator.wakeLock` + авто-перезапрос при `visibilitychange` | то же (если поддерживается) |

Экран не гаснет, пока идёт подход; wake lock отпускается на паузе, сбросе, закрытии и финише таймера.

### Сборка в GitHub Actions
`.github/workflows/build-apk.yml` запускается на **push в `main`** и вручную через **workflow_dispatch**:

Node 24 → JDK 21 (temurin) → Android SDK → Gradle (с кэшем `gradle/actions/setup-gradle`) → `npm ci` → `npm run build:web` → `npx cap add android` → `npx cap sync android` → генерация launcher-иконок → `./gradlew assembleDebug` → `SpineUp-latest.apk`.

Результат:
- артефакт **SpineUp-debug-apk** (30 дней);
- релиз **SpineUp Latest APK** с тегом `latest` — чистый `.apk` скачивается напрямую со страницы Releases без ZIP.

> Если принципиально нужен тулчейн «Node 20 + Java 17», перейди на Capacitor 7.x: `npm i @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7` и поставь `NODE_VERSION: '20'`, `JAVA_VERSION: '17'` в workflow. С Capacitor 9 эта связка несовместима.

### Иконки приложения
- **PWA:** `assets/icons/icon-192.png` и `icon-512.png` прописаны в `manifest.json`, `sw.js` и `index.html`. Перегенерация (Windows): `powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1`.
- **Android launcher:** `node scripts/generate-android-icons.mjs` рисует `mipmap-*/ic_launcher(.round).png` и `ic_launcher_foreground.png` (adaptive) в фирменных цветах и перекрашивает `ic_launcher_background` в `#0B1120`. Скрипт без зависимостей (свой PNG-энкодер), поэтому запускается и в CI, и локально.

## Профили, доп-блок и авто-тренировка

**Профили.** У каждого упражнения есть `profiles: ['all', 'morning', 'evening']`. Переключатель `Весь / Утро / Вечер` в карточке прогресса меняет `settings.profile` и список карточек:

| Профиль | Упражнений (с доп-блоком) | Без доп-блока |
|---|---|---|
| Весь | 8 | 6 |
| Утро | 5 (кобра, ребёнок, ангелы, планка, шея) | 4 |
| Вечер | 8 (+ вис, лодочка, челюсть) | 6 |

Прогресс дня (`completedCount / percent`) считается по активному профилю, а **стрик и история за 30 дней** — по всем упражнениям, у которых есть прогресс, поэтому переключение профиля их не обнуляет.

**Доп-блок «Шея и челюсть»** (`isExtraBlock: true`, `categoryType: 'relax'`, чип фиолетовый):
- `chin_tucks` — 3×10 повт., есть во всех профилях;
- `jaw_relax` — 2×45 сек, только вечером;
- иллюстрации — `assets/img/chin-tucks.svg` и `jaw-relax.svg`.

**Авто-тренировка** (`js/workout.js`) запускается кнопкой «▶ Начать комплекс»:

```
PREP (settings.prepSeconds, по умолчанию 5с) → WORK → REST (settings.restSeconds, 25с) → … → DONE
```

- очередь строится из оставшихся подходов (`done === true` и `sets >= targetSets` пропускаются; при повторном запуске выполненного комплекса приложение спросит «Пройти заново?»);
- `metricType: 'time'` — обратный отсчёт с кольцом, бипами и `hapticImpact` на 3-2-1, авто-зачёт подхода и `hapticNotification('SUCCESS')` на финише;
- `metricType: 'reps'` — целевое число повторений и кнопка «Готово — к отдыху» (плюс секундомер);
- REST — превью следующего подхода, `+15с` и «Пропустить отдых»;
- управление: `Пауза / Продолжить`, `Пропустить подход`, `Закрыть`; Android-«Назад» ставит сессию на паузу и спрашивает подтверждение (подходы уже сохранены);
- `requestWakeLock()` держит экран включённым на время сессии, `releaseWakeLock()` — на паузе/закрытии/финише;
- звук и вибрация подчиняются `settings.sound` / `settings.vibrate`.

Новые настройки (вкладка «Данные»): тумблер доп-блока, подготовка `3/5/10 сек`, отдых `15/25/30/45 сек`. Старый `localStorage` без этих полей загружается с дефолтами (`all`, `true`, `5`, `25`) — миграция не нужна.

## Контекст для доработки в DeepSeek / Cline

**Стек:** Vanilla ES Modules (`index.html`, `css/styles.css`, `js/exercises.js`, `js/storage.js`, `js/timer.js`, `js/app.js`), PWA (`manifest.json`, `sw.js`), обёртка для Android через Capacitor 9 (`package.json`, `capacitor.config.json`, `scripts/build-dist.mjs`). Без сборщиков и фреймворков во фронтенде.

**Хранилище:** `localStorage` под ключом `spineup_data_v1`.

**Схема состояния:**
```js
state = {
  version: 1,
  settings: { sound: true, vibrate: true },
  days: {
    'YYYY-MM-DD': {
      exercises: { [exId]: { sets, amount, done } },
      habits: { [habitId]: boolean }
    }
  },
  heights: {
    'YYYY-MM-DD': { morning, evening, note, updatedAt }
  }
}
```

**Публичный API модулей (на что можно опираться при доработках):**
- `exercises.js` → `EXERCISES[]` (`id`, `title`, `category`, `categoryType`, `targetText`, `targetSets`, `defaultAmount`, `amountStep`, `unit`, `metricType: 'time' | 'reps'`, `defaultTimer`, `image`, `steps[]`, `tip`), `DAILY_HABITS[]`.
- `storage.js` → `getTodayKey`, `formatDateKey`, `parseDateKey`, `shiftDateKey`, `formatDateRu`, `formatShortDate`, `loadState`, `saveState`, `ensureDayData`, `getDayExercise`, `getDayCompletion`, `calculateStreak`, `getLast30DaysStats`, `saveHeightEntry`, `deleteHeightEntry`, `resetDay`, `clearAllData`, `exportBackupJson`, `parseImportJson`.
- `timer.js` → `class WorkoutTimer { setDuration, start, pause, toggle, reset, stop, totalSeconds, running }`, `formatSeconds`.

**Правила, которые важно не сломать:**
- Любое изменение слоя данных должно проходить через `ensureDayData` → объект дня, иначе `getDayCompletion` не увидит запись.
- Новая дата = `shiftDateKey`/`formatDateKey` (локальное время, без `toISOString()` — иначе сдвиг дня в часовых поясах).
- Картинки упражнений подключаются относительным путём `assets/img/<file>.jpg`; при отсутствии файла в модалке показывается fallback.
- При изменении HTML/CSS/JS поднимай `CACHE_NAME` в `sw.js` (например, `spineup-v2`), иначе у пользователей останется старая версия из кэша.
