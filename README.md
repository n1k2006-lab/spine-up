# SpineUp — Трекер осанки, декомпрессии позвоночника и замеров роста

Лёгкое офлайн-PWA приложение на чистом HTML / CSS / модульном ES6 JS (без сборщиков и зависимостей).

## Возможности
- Ежедневный чек-лист из 6 упражнений (декомпрессия + укрепление спины и кора) с подсчётом подходов, секунд и повторений.
- Карточки техники с иллюстрациями и советами.
- **Свои упражнения** (`+ Своё`): название, категория, тип «время / повторения», целевые подходы, профили «Утро / Вечер» и совет.
- **Редактор целей**: у любого упражнения (встроенного или своего) можно поменять число подходов и значение за подход прямо в модалке «Инфо».
- **Мягкая автопрогрессия**: если упражнение закрыто 3 тренировочных дня подряд, приложение ненавязчиво предлагает поднять цель на +5 сек / +2 повт.
- Встроенный таймер подхода со звуковым сигналом (Web Audio API) и вибрацией + кнопка быстрого зачёта подхода.
- Трекер бытовых привычек для осанки.
- История активности за 30 дней и счётчик серии дней подряд (streak).
- Журнал замеров роста (утро / вечер) с расчётом дневной просадки и **графиком динамики на `<canvas>`** (периоды 14 / 30 дней / всё время).
- Полная офлайн-работа (Service Worker + PWA Manifest) и бэкап/восстановление данных в JSON.
- **Локальные напоминания (Android, APK)**: утренний замер роста, вечерняя декомпрессия и дневные чек-ины осанки/челюсти. Полностью офлайн через `@capacitor/local-notifications`, без серверов и push-инфраструктуры.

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
│   │   ├── jaw-relax.svg      # Расслабление челюсти (доп-блок)
│   │   └── custom-exercise.svg # Иконка своих упражнений
│   └── icons/
│       ├── icon-192.png       # PWA-иконка (скруглённая)
│       └── icon-512.png       # PWA-иконка (full-bleed, maskable)
├── css/
│   └── styles.css
├── js/
│   ├── exercises.js           # данные упражнений, категории и эффективные цели
│   ├── storage.js             # localStorage, стрики, замеры, свои упражнения, бэкап
│   ├── progression.js         # мягкая автопрогрессия (+5 сек / +2 повт., snooze 3 дня)
│   ├── chart.js               # график роста на <canvas> (DPR, заливка, сетка 0.5 см)
│   ├── timer.js               # таймер подхода (звук + вибрация + wake lock)
│   ├── workout.js             # авто-тренировка: очередь подходов и фазы PREP/WORK/REST/DONE
│   ├── native.js              # обёртки над плагинами Capacitor (status bar, haptics, back, wake lock)
│   ├── notifications.js       # локальные напоминания Android (канал, расписание, тап по уведомлению)
│   └── app.js                 # вся логика интерфейса
├── scripts/
│   ├── build-dist.mjs         # копирует веб-файлы в dist/ для Capacitor
│   ├── test-core.mjs          # рантайм-тесты ядра в Node (npm test)
│   ├── generate-android-icons.mjs # launcher-иконки mipmap-* + иконка уведомлений drawable/ic_stat_spineup.xml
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

Node 24 → JDK 21 (temurin) → постоянный debug-keystore → Android SDK → Gradle (с кэшем `gradle/actions/setup-gradle`) → `npm ci` → проверки (`node --check js/*.js`, `npm test`) → `npm run build:web` → `npx cap add android` → `npx cap sync android` → `Set versionCode` → генерация launcher-иконок → `./gradlew assembleDebug` → `SpineUp-latest.apk`.

Workflow сам сохраняет постоянный `.github/debug.keystore` (генерирует через `keytool` при первом запуске и коммитит в ветку) и инкрементит `versionCode` из `github.run_number`, поэтому новые APK ставятся поверх старых без удаления приложения и потери данных.

Результат:
- артефакт **SpineUp-debug-apk** (30 дней);
- релиз **SpineUp Latest APK** с тегом `latest` — чистый `.apk` скачивается напрямую со страницы Releases без ZIP.

> Если принципиально нужен тулчейн «Node 20 + Java 17», перейди на Capacitor 7.x: `npm i @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7` и поставь `NODE_VERSION: '20'`, `JAVA_VERSION: '17'` в workflow. С Capacitor 9 эта связка несовместима.

### Иконки приложения
- **PWA:** `assets/icons/icon-192.png` и `icon-512.png` прописаны в `manifest.json`, `sw.js` и `index.html`. Перегенерация (Windows): `powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1`.
- **Android launcher:** `node scripts/generate-android-icons.mjs` рисует `mipmap-*/ic_launcher(.round).png` и `ic_launcher_foreground.png` (adaptive) в фирменных цветах и перекрашивает `ic_launcher_background` в `#0B1120`. Скрипт без зависимостей (свой PNG-энкодер), поэтому запускается и в CI, и локально.
- **Иконка уведомлений:** тот же скрипт пишет `res/drawable/ic_stat_spineup.xml` — монохромный Android Vector Drawable (стрелка вверх, `#FFFFFF`, `24dp × 24dp`). Имя ресурса указано в `capacitor.config.json` → `plugins.LocalNotifications.smallIcon`, цвет тонировки — `iconColor: "#38bdf8"`. Скрипт запускается **после** `npx cap sync android` и **до** `gradlew`, поэтому drawable попадает в собранный APK.

## Локальные напоминания (Android)

Полностью локальные уведомления через `@capacitor/local-notifications` (`^9.0.0`, peer `@capacitor/core >= 9`): **никаких серверов, push-токенов и сетевых запросов** — Android планирует уведомления сам через `AlarmManager` и восстанавливает их после перезагрузки.

**Что умеет (вкладка «Данные» → карточка «Напоминания (Android)»):**

| Напоминание | ID | По умолчанию | Текст | Тап открывает |
|---|---|---|---|---|
| Утренний замер роста | `101` | `08:00` | «Замерь рост у стены сразу после сна и запиши в SpineUp» | вкладку «Рост» (`extra.tab: 'height'`) |
| Вечерняя декомпрессия спины | `102` | `21:00` | «Пора пройти комплекс декомпрессии и расслабить спину перед сном» | «Сегодня» (`extra.tab: 'today'`) |
| Дневные чек-ины осанки и челюсти | `201`, `202` | `13:00`, `17:00` | «Расправь плечи, убери шею от экрана, расслабь челюсть» | «Сегодня» (`extra.tab: 'today'`) |

- У каждого напоминания тумблер и `<input type="time">` (у дневных — два поля времени). Значения хранятся в `settings.reminders` и переезжают в JSON-бэкапе.
- Кнопка **«Отправить тест (через 3 сек)»** планирует одноразовое уведомление (`schedule: { at: Date.now() + 3000 }`), чтобы сразу проверить звук, иконку и канал.
- В вебе (GitHub Pages) карточка полностью рабочая: настройки сохраняются в `localStorage`, но над карточкой видна плашка «работают в Android-приложении (APK)», а тест отвечает toast'ом — плагина нет, все функции безопасно превращаются в no-op.

**Модуль `js/notifications.js`** (без bare-imports, доступ только через `window.Capacitor?.Plugins?.LocalNotifications`):

| Функция | Что делает |
|---|---|
| `isNotificationsSupported()` | `Boolean(isNativeAndroid() && window.Capacitor?.Plugins?.LocalNotifications)` |
| `ensureNotificationChannel()` | канал `spineup_reminders` («Напоминания SpineUp», `importance: 4`, `vibration: true`, свет `#38bdf8`) |
| `checkNotificationPermission()` | `'granted' \| 'denied' \| 'prompt' \| 'unsupported'` без показа диалога |
| `requestNotificationPermission()` | `checkPermissions()` → при необходимости `requestPermissions()`; возвращает `'granted' \| 'denied' \| 'unsupported'` |
| `buildReminderPayloads(reminders)` | **чистая** функция: раскладывает настройки в массив уведомлений (ID, заголовок, текст, `extra.tab`, `schedule.on { hour, minute }`, `allowWhileIdle`) |
| `syncReminders(reminders)` | отменяет весь пул `[101, 102, 201, 202]`, затем планирует включённые; возвращает `{ supported, scheduledIds }`. Без `Capacitor` — `{ supported: false, scheduledIds: [] }` |
| `sendTestNotification()` | тестовое уведомление через 3 секунды |
| `setupNotificationTapHandler(onOpenTab)` | слушает `localNotificationActionPerformed` и вызывает `onOpenTab(notification.extra.tab)` |

**Поведение в APK:**
- при включении любого тумблера сразу запрашивается разрешение; при отказе тумблер откатывается назад и показывается toast (статусы в карточке: «Разрешены / Запрещены / Не запрошены»);
- `syncReminders()` вызывается после каждого изменения настроек, а на старте приложения — только если разрешение уже выдано (диалог не всплывает без действия пользователя), поэтому расписание восстанавливается после перезапуска и после импорта JSON-бэкапа;
- планирование обёрнуто в `try/catch`: если конкретная прошивка ограничивает `allowWhileIdle` / exact alarms, уведомление планируется повторно без этого флага, а при полном отказе — просто пропускается (приложение не падает);
- `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` и `SCHEDULE_EXACT_ALARM` **мержит сам плагин** (в его `AndroidManifest.xml`), поэтому `android/app/src/main/AndroidManifest.xml` руками патчить не нужно — достаточно `npx cap sync android`.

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
- иллюстрации — `assets/img/chin-tucks.svg` и `jaw-relax.svg`, анимации — `assets/img/chin-tucks.gif` и `jaw-relax.gif`.

**Авто-тренировка** (`js/workout.js`) запускается кнопкой «▶ Начать комплекс»:

```
PREP (settings.prepSeconds, по умолчанию 5с) → WORK → REST (settings.restSeconds, 25с) → … → DONE
```

- очередь строится из оставшихся подходов (`done === true` и `sets >= targetSets` пропускаются; при повторном запуске выполненного комплекса приложение спросит «Пройти заново?»);
- порядок задаёт `settings.workoutOrder`: `'circuit'` (по умолчанию) — кругами, по одному подходу каждого упражнения (1-е подходы всех, затем 2-е и т.д.), `'sets'` — все подходы упражнения подряд. Частично выполненное упражнение пропускается в уже пройденных кругах и возвращается в следующем; в каждом элементе очереди есть `round` / `totalRounds`, а на экране показывается «Круг 2 из 3 • Шаг 10 из 23»;
- `metricType: 'time'` — обратный отсчёт с кольцом, бипами и `hapticImpact` на 3-2-1, авто-зачёт подхода и `hapticNotification('SUCCESS')` на финише;
- `metricType: 'reps'` — целевое число повторений и кнопка «Готово — к отдыху» (плюс секундомер);
- PREP показывает GIF-анимацию техники и сразу раскрытый спойлер «📖 Как выполнять» (шаги + совет), WORK — компактную анимацию над таймером и свёрнутый спойлер;
- REST — превью следующего подхода (GIF + совет), `+15с`, «Пропустить отдых» и `Пауза / Продолжить`;
- управление: `Пауза / Продолжить`, `Пропустить подход`, `Закрыть`; Android-«Назад» и `Escape` ставят сессию на паузу и спрашивают подтверждение (подходы уже сохранены), после отмены таймер продолжает идти только если он шёл до этого;
- `requestWakeLock()` держит экран включённым на время сессии, `releaseWakeLock()` — на паузе/закрытии/финише;
- звук и вибрация подчиняются `settings.sound` / `settings.vibrate`, а сам звук идёт через общий синглтон `js/audio.js` (один `AudioContext` на приложение, без утечки контекстов в WebView).

Новые настройки (вкладка «Данные»): тумблер доп-блока, подготовка `3/5/10 сек`, отдых `15/25/30/45 сек`, порядок авто-тренировки `circuit`/`sets`. Старый `localStorage` без этих полей загружается с дефолтами (`all`, `true`, `5`, `25`, `circuit`) — миграция не нужна. Карточка «Напоминания (Android)» хранит `settings.reminders`, и бэкап без этого поля тоже получает дефолты (`false`, `08:00`, `21:00`, `13:00`/`17:00`) — подробности в разделе «Локальные напоминания (Android)».

### Цели, свои упражнения и автопрогрессия

**Единый селектор** — `getEffectiveExerciseList(state)` в `js/storage.js`. Он собирает базовые и свои упражнения, применяет `exerciseOverrides` и фильтрует по `settings.profile` + `settings.includeExtraBlock`. Именно его используют вкладка «Сегодня», таймер, расчёт прогресса дня и очередь `buildWorkoutItems()`.

**Цели.** В модалке «Инфо» есть блок «Быстрая настройка цели»: подходы + сек/повт., кнопки «Сохранить цель» и «Сбросить к стандарту». Переопределение хранится в `state.exerciseOverrides[exId] = { targetSets, defaultAmount }`; если значения совпали с заводскими, запись удаляется.

**Свои упражнения.** Кнопка `+ Своё` над списком открывает модалку: название, категория (`decompression` / `strength` / `relax`), тип (`time` / `reps`), целевые подходы, значение за подход, профили «Утро / Вечер» и короткий совет. Упражнение получает `id: 'custom_<timestamp>'`, `isCustom: true` и картинку `assets/img/custom-exercise.svg`, поэтому карточка, модалка, таймер и авто-тренировка работают с ним без спецкейсов. Для своих упражнений в модалке есть «Удалить упражнение» с подтверждением: `state.customExercises` и его настройки удаляются, а `state.days` не трогается — прошлая история и стрики остаются.

**Мягкая автопрогрессия** (`js/progression.js`, чистая функция `getProgressionSuggestions`):
- упражнение закрыто (`done === true` и `sets >= targetSets`) в 3 последних активных тренировочных днях подряд;
- предложение не принимали и не откладывали последние 3 дня (`state.progressionDismissed[exId]`);
- не достигнут потолок: `180 сек` для `time`, `50 повт.` для `reps`.

На вкладке «Сегодня» над списком появляется максимум 1–2 компактные карточки: «🔥 «Планка» закрыто 3 дня подряд — поднять цель с 45 до 50 сек?».
- **«Поднять»** пишет `defaultAmount` в `exerciseOverrides` и обновляет значение на сегодня, если подходов ещё нет;
- **«Позже»** записывает дату в `progressionDismissed` и скрывает предложение на 3 дня.

### График роста

`js/chart.js` рисует на `<canvas>` две линии — **утро** (`#38bdf8`) и **вечер** (`#10b981`) — с полупрозрачной заливкой между ними, точками замеров, сеткой с подписями в см (шаг 0.5 см) и датами по оси X. Переключатель периода — `14 дн.` / `30 дн.` / `Все`. Отрисовка учитывает `window.devicePixelRatio`, а при `resize` окна и при открытии вкладки график перерисовывается (`renderHeightChart()`); пока замеров меньше двух дней, вместо графика показывается заглушка с подсказкой.

## Контекст для доработки в DeepSeek / Cline

**Стек:** Vanilla ES Modules (`index.html`, `css/styles.css`, `js/exercises.js`, `js/storage.js`, `js/progression.js`, `js/chart.js`, `js/audio.js`, `js/timer.js`, `js/workout.js`, `js/notifications.js`, `js/app.js`), PWA (`manifest.json`, `sw.js`), обёртка для Android через Capacitor 9 (`package.json`, `capacitor.config.json`, `scripts/build-dist.mjs`). Без сборщиков и фреймворков во фронтенде.

**Хранилище:** `localStorage` под ключом `spineup_data_v1`.

**Схема состояния:**
```js
state = {
  version: 1,
  settings: {
    sound, vibrate, profile, includeExtraBlock, prepSeconds, restSeconds,
    reminders: {
      morningHeight: { enabled, time: 'HH:MM' },
      eveningWorkout: { enabled, time: 'HH:MM' },
      posturePing: { enabled, times: ['HH:MM', 'HH:MM'] }
    }
  },
  days: {
    'YYYY-MM-DD': {
      exercises: { [exId]: { sets, amount, done } },
      habits: { [habitId]: boolean }
    }
  },
  heights: {
    'YYYY-MM-DD': { morning, evening, note, updatedAt }
  },
  exerciseOverrides: { [exId]: { targetSets, defaultAmount } }, // свои цели
  customExercises: [ { id: 'custom_<timestamp>', isCustom: true, ...полная схема упражнения } ],
  progressionDismissed: { [exId]: 'YYYY-MM-DD' }              // когда предложение приняли/отложили
}
```

**Публичный API модулей (на что можно опираться при доработках):**
- `exercises.js` → `EXERCISES[]` (`id`, `title`, `category`, `categoryType`, `targetText`, `targetSets`, `defaultAmount`, `amountStep`, `unit`, `metricType: 'time' | 'reps'`, `defaultTimer`, `image`, `steps[]`, `tip`), `DAILY_HABITS[]`, `EXERCISE_CATEGORIES`, `CUSTOM_EXERCISE_METRICS`, `buildCustomExercise`, `applyExerciseOverride`, `getAllExercises({ exerciseOverrides, customExercises })`, `getActiveExercises({ profile, includeExtraBlock, exerciseOverrides, customExercises })`, `formatTargetText`.
- `storage.js` → `getTodayKey`, `formatDateKey`, `parseDateKey`, `shiftDateKey`, `formatDateRu`, `formatShortDate`, `loadState`, `saveState`, `ensureDayData`, `getDayExercise`, `getDayCompletion`, `dayHasActivity`, `calculateStreak`, `getLast30DaysStats`, `getAllExerciseDefs`, `getEffectiveExerciseList`, `findExerciseDef`, `getBaseExerciseDef`, `setExerciseOverride`, `resetExerciseOverride`, `addCustomExercise`, `deleteCustomExercise`, `normalizeExerciseOverrides`, `normalizeCustomExercises`, `normalizeProgressionDismissed`, `normalizeSettings`, `normalizeReminders`, `isValidReminderTime`, `DEFAULT_REMINDERS`, `saveHeightEntry`, `deleteHeightEntry`, `resetDay`, `clearAllData`, `exportBackupJson`, `parseImportJson`.
- `progression.js` → `getProgressionSuggestions(state, list, { todayKey, limit })`, `applyProgressionSuggestion`, `dismissProgressionSuggestion`, `isProgressionSnoozed`, `getRecentTrainingDays`, `PROGRESSION_RULES`.
- `chart.js` → `buildHeightSeries(heights, { rangeDays })`, `drawHeightChart(canvas, series)`, `HEIGHT_CHART_RANGES`, `formatShortHeightDate`.
- `timer.js` → `class WorkoutTimer { setDuration, start, pause, toggle, reset, stop, totalSeconds, running }`, `formatSeconds`.
- `workout.js` → `buildWorkoutItems(state, dateKey, exerciseList)`, `class WorkoutSession`, `WORKOUT_PHASES`.
- `notifications.js` → `isNotificationsSupported`, `ensureNotificationChannel`, `checkNotificationPermission`, `requestNotificationPermission`, `buildReminderPayloads`, `syncReminders`, `sendTestNotification`, `setupNotificationTapHandler`, `REMINDER_CHANNEL_ID`, `REMINDER_IDS`, `REMINDER_POOL_IDS`, `TEST_NOTIFICATION_DELAY_MS`.

**Правила, которые важно не сломать:**
- Любое изменение слоя данных должно проходить через `ensureDayData` → объект дня, иначе `getDayCompletion` не увидит запись.
- Новая дата = `shiftDateKey`/`formatDateKey` (локальное время, без `toISOString()` — иначе сдвиг дня в часовых поясах).
- Картинки упражнений подключаются относительным путём `assets/img/<file>.jpg`; при отсутствии файла в модалке показывается fallback.
- Список упражнений берётся только через `getEffectiveExerciseList(state)` / `findExerciseDef(state, id)`, иначе переопределённые цели и свои упражнения не попадут в UI и авто-тренировку.
- При изменении HTML/CSS/JS поднимай `CACHE_NAME` в `sw.js` (сейчас `spineup-v6`) и добавляй новые файлы в `STATIC_ASSETS` (там уже есть `./js/notifications.js`), иначе у пользователей останется старая версия из кэша.
- Плагины Capacitor подключаются только в `js/native.js` / `js/notifications.js` через `window.Capacitor?.Plugins`; bare-imports внутри `js/` запрещены (`npm test` это проверяет).
- Проверки: `npm test` (рантайм-тесты ядра, включая старый JSON-бэкап, цели, свои упражнения, автопрогрессию, порядок авто-тренировки `circuit`/`sets`, поля `describeItem` для GIF и техники, историю с выключенным доп-блоком, нормализацию `settings.reminders`, `buildReminderPayloads` и `syncReminders` с моком плагина), `node --check js/*.js`, `npm run build:web`.
