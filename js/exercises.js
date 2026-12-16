export const EXERCISES = [
  {
    id: 'dead_hang',
    title: 'Вис на турнике',
    category: 'Декомпрессия',
    categoryType: 'decompression',
    targetText: '3–4 подхода по 30–60 сек',
    targetSets: 3,
    defaultAmount: 45,
    amountStep: 5,
    unit: 'сек',
    metricType: 'time',
    defaultTimer: 45,
    profiles: ['all', 'evening'],
    image: 'assets/img/dead-hang.jpg',
    animation: 'assets/img/dead-hang.gif',
    steps: [
      'Возьмись за перекладину прямым хватом на ширине плеч.',
      'Плавно опустись в полный вис, расслабив поясницу и таз.',
      'Дыши ровно и глубоко, не втягивай плечи в уши.',
      'Сходи плавно на носки или подставку — не спрыгивай.'
    ],
    tip: 'Резкий прыжок с турника моментально сжимает межпозвоночные диски обратно и сводит эффект на нет.'
  },
  {
    id: 'cobra',
    title: 'Поза «Кобра»',
    category: 'Декомпрессия',
    categoryType: 'decompression',
    targetText: '3–4 подхода по 20–30 сек',
    targetSets: 3,
    defaultAmount: 30,
    amountStep: 5,
    unit: 'сек',
    metricType: 'time',
    defaultTimer: 30,
    profiles: ['all', 'morning', 'evening'],
    image: 'assets/img/cobra.jpg',
    animation: 'assets/img/cobra.gif',
    steps: [
      'Ляг на живот, ладони поставь на пол на уровне груди.',
      'На вдохе плавно выжми грудную клетку вверх, расправляя плечи.',
      'Таз и бёдра оставляй прижатыми к коврику, взгляд направлен вперёд.',
      'Задержись в верхней точке без боли в пояснице, затем медленно опустись.'
    ],
    tip: 'Тянись грудью вперёд и вверх, а не заламывай поясницу — так раскрывается грудной отдел.'
  },
  {
    id: 'childs_pose',
    title: 'Поза ребёнка + Кошка-Корова',
    category: 'Декомпрессия',
    categoryType: 'decompression',
    targetText: '3 подхода по 30–40 сек',
    targetSets: 3,
    defaultAmount: 40,
    amountStep: 5,
    unit: 'сек',
    metricType: 'time',
    defaultTimer: 40,
    profiles: ['all', 'morning', 'evening'],
    image: 'assets/img/childs-pose.jpg',
    animation: 'assets/img/childs-pose.gif',
    steps: [
      'На четвереньках сделай 8–10 плавных прогибов и округлений спины.',
      'Опусти таз на пятки, колени слегка разведи в стороны.',
      'Максимально вытяни прямые руки вперёд по коврику, лоб опусти к полу.',
      'На каждом выдохе тянись пальцами ещё на сантиметр дальше.'
    ],
    tip: 'Отлично снимает вечернее напряжение с поясницы и широчайших мышц перед сном.'
  },
  {
    id: 'superman',
    title: '«Лодочка» (гиперэкстензия)',
    category: 'Укрепление',
    categoryType: 'strength',
    targetText: '3 подхода по 12–15 повт.',
    targetSets: 3,
    defaultAmount: 15,
    amountStep: 1,
    unit: 'повт.',
    metricType: 'reps',
    defaultTimer: 30,
    profiles: ['all', 'evening'],
    image: 'assets/img/superman.jpg',
    animation: 'assets/img/superman.gif',
    steps: [
      'Ляг на живот, вытяни прямые руки вперёд, ноги держи вместе.',
      'Одновременно приподними грудь, руки и прямые ноги на 10–15 см от пола.',
      'Задержись наверху на 1–2 секунды, сводя лопатки.',
      'Плавно опустись на коврик без рывков.'
    ],
    tip: 'Смотри в пол, не запрокидывай голову — шея должна быть продолжением позвоночника.'
  },
  {
    id: 'wall_angels',
    title: '«Ангелы у стены»',
    category: 'Укрепление',
    categoryType: 'strength',
    targetText: '3 подхода по 12 повт.',
    targetSets: 3,
    defaultAmount: 12,
    amountStep: 1,
    unit: 'повт.',
    metricType: 'reps',
    defaultTimer: 40,
    profiles: ['all', 'morning', 'evening'],
    image: 'assets/img/wall-angels.jpg',
    animation: 'assets/img/wall-angels.gif',
    steps: [
      'Прижмись к ровной стене затылком, лопатками, ягодицами и пятками.',
      'Согни руки под 90° и прижми локти и тыльную сторону кистей к стене.',
      'Медленно скользи руками вверх, не отрывая поясницу и запястья от стены.',
      'Плавно вернись в нижнюю точку, сильно сводя лопатки.'
    ],
    tip: 'Если поясница отрывается — отступи пятками на 10–15 см от стены и чуть согни колени.'
  },
  {
    id: 'plank',
    title: 'Планка на предплечьях',
    category: 'Укрепление',
    categoryType: 'strength',
    targetText: '3 подхода по 40–60 сек',
    targetSets: 3,
    defaultAmount: 45,
    amountStep: 5,
    unit: 'сек',
    metricType: 'time',
    defaultTimer: 45,
    profiles: ['all', 'morning', 'evening'],
    image: 'assets/img/plank.jpg',
    animation: 'assets/img/plank.gif',
    steps: [
      'Прими упор на предплечья, локти строго под плечевыми суставами.',
      'Вытяни тело в ровную струну от макушки до пяток.',
      'Подкрути таз слегка внутрь, напряги пресс и ягодицы.',
      'Удерживай ровную линию, не проваливая поясницу.'
    ],
    tip: 'Сильный кор не даёт тазу заваливаться вперёд — это напрямую бережёт 1–1,5 см роста.'
  },
  {
    id: 'chin_tucks',
    title: 'Втягивание подбородка (шея)',
    category: 'Шея и челюсть',
    categoryType: 'relax',
    isExtraBlock: true,
    targetText: '3 подхода по 10 повт.',
    targetSets: 3,
    defaultAmount: 10,
    amountStep: 1,
    unit: 'повт.',
    metricType: 'reps',
    defaultTimer: 30,
    profiles: ['all', 'morning', 'evening'],
    image: 'assets/img/chin-tucks.svg',
    animation: 'assets/img/chin-tucks.gif',
    steps: [
      'Сядь или встань ровно, взгляд прямо, плечи опущены и расслаблены.',
      'Мягко отведи подбородок назад, как будто делаешь «двойной подбородок».',
      'Задержись на 2–3 секунды, ощущая вытяжение задней поверхности шеи.',
      'Плавно верни голову в исходное положение и повтори без рывков.'
    ],
    tip: 'Движение маленькое и медленное: тянись затылком вверх, а не дави подбородком в горло.'
  },
  {
    id: 'jaw_relax',
    title: 'Расслабление челюсти и массаж скул',
    category: 'Шея и челюсть',
    categoryType: 'relax',
    isExtraBlock: true,
    targetText: '2 подхода по 45 сек',
    targetSets: 2,
    defaultAmount: 45,
    amountStep: 5,
    unit: 'сек',
    metricType: 'time',
    defaultTimer: 45,
    profiles: ['all', 'evening'],
    image: 'assets/img/jaw-relax.svg',
    animation: 'assets/img/jaw-relax.gif',
    steps: [
      'Положи кончики пальцев на скулы и круговыми движениями промассируй жевательные мышцы.',
      'Приоткрой рот так, чтобы челюсть не щёлкала, и расслабь язык у нижних зубов.',
      'Сделай медленный вдох носом и длинный выдох через рот, отпуская зажим челюсти.',
      'Заверши мягким поглаживанием от скул к вискам и вниз по боковой поверхности шеи.'
    ],
    tip: 'Держи зубы разомкнутыми, а губы сомкнутыми — это физиологически спокойное положение челюсти.'
  }
];

// ========================
// Категории, свои упражнения и переопределённые цели
// ========================

export const CUSTOM_EXERCISE_IMAGE = 'assets/img/custom-exercise.svg';

// Категории для модалки «Своё упражнение»: label показывается пользователю,
// categoryType управляет цветом чипа и стилями карточки.
export const EXERCISE_CATEGORIES = [
  { categoryType: 'decompression', label: 'Декомпрессия' },
  { categoryType: 'strength', label: 'Укрепление' },
  { categoryType: 'relax', label: 'Шея и челюсть' }
];

// Тип упражнения: время (сек) или повторения.
export const CUSTOM_EXERCISE_METRICS = [
  { id: 'time', label: 'Время (сек)', unit: 'сек', amountStep: 5, defaultAmount: 30, defaultTimer: 30 },
  { id: 'reps', label: 'Повторения', unit: 'повт.', amountStep: 1, defaultAmount: 10, defaultTimer: 30 }
];

export const MAX_TARGET_SETS = 20;
export const MAX_EXERCISE_AMOUNT = 600;

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function pluralSets(count) {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return 'подходов';
  if (last === 1) return 'подход';
  if (last >= 2 && last <= 4) return 'подхода';
  return 'подходов';
}

// Единый формат цели для карточек, модалки и предложений прогрессии.
export function formatTargetText(sets, amount, unit) {
  return `${sets} ${pluralSets(sets)} по ${amount} ${unit}`;
}

// 'all' — упражнение входит в полный комплекс; morning/evening — профили.
export function normalizeCustomProfiles(profiles) {
  const list = Array.isArray(profiles) ? profiles : [];
  const picked = [...new Set(list.filter((p) => p === 'morning' || p === 'evening'))];
  return ['all', ...picked];
}

// Собирает своё упражнение в той же схеме, что и базовые (id custom_<timestamp>).
export function buildCustomExercise(input = {}) {
  const metric =
    CUSTOM_EXERCISE_METRICS.find((item) => item.id === input.metricType) ?? CUSTOM_EXERCISE_METRICS[0];
  const category =
    EXERCISE_CATEGORIES.find((item) => item.categoryType === input.categoryType) ?? EXERCISE_CATEGORIES[1];

  const targetSets = clampInt(input.targetSets, 1, MAX_TARGET_SETS, 3);
  const defaultAmount = clampInt(input.defaultAmount, 1, MAX_EXERCISE_AMOUNT, metric.defaultAmount);
  const title = String(input.title ?? '').trim().slice(0, 48) || 'Своё упражнение';
  const tip = String(input.tip ?? '').trim().slice(0, 160);

  return {
    id: typeof input.id === 'string' && input.id ? input.id : `custom_${Date.now()}`,
    title,
    category: category.label,
    categoryType: category.categoryType,
    isCustom: true,
    targetText: formatTargetText(targetSets, defaultAmount, metric.unit),
    targetSets,
    defaultAmount,
    amountStep: metric.amountStep,
    unit: metric.unit,
    metricType: metric.id,
    defaultTimer: metric.defaultTimer,
    profiles: normalizeCustomProfiles(input.profiles),
    image: CUSTOM_EXERCISE_IMAGE,
    steps: [
      'Займи удобное исходное положение и выровняй дыхание.',
      `Выполняй по ${defaultAmount} ${metric.unit} в спокойном темпе, без рывков.`,
      'Следи за ровной спиной и не задерживай дыхание.'
    ],
    tip: tip || 'Своё упражнение: двигайся плавно и не работай через боль.'
  };
}

// Возвращает копию упражнения с переопределённой целью (подходы / значение за подход).
export function applyExerciseOverride(exercise, override) {
  if (!exercise || !override || typeof override !== 'object') return exercise;

  const targetSets = Number(override.targetSets);
  const defaultAmount = Number(override.defaultAmount);
  const hasSets = Number.isFinite(targetSets) && targetSets > 0;
  const hasAmount = Number.isFinite(defaultAmount) && defaultAmount > 0;
  if (!hasSets && !hasAmount) return exercise;

  const next = {
    ...exercise,
    targetSets: hasSets ? clampInt(targetSets, 1, MAX_TARGET_SETS, exercise.targetSets) : exercise.targetSets,
    defaultAmount: hasAmount
      ? clampInt(defaultAmount, 1, MAX_EXERCISE_AMOUNT, exercise.defaultAmount)
      : exercise.defaultAmount,
    hasCustomTarget: true
  };

  next.targetText = formatTargetText(next.targetSets, next.defaultAmount, next.unit);
  return next;
}

// Базовое определение упражнения без переопределений (для «Сбросить к стандарту»).
export function findBaseExercise(exId, customExercises = []) {
  const base = EXERCISES.find((exercise) => exercise.id === exId);
  if (base) return base;
  const custom = (Array.isArray(customExercises) ? customExercises : []).find((exercise) => exercise?.id === exId);
  return custom ? buildCustomExercise(custom) : null;
}

// Полный список: базовые + свои упражнения, уже с актуальными целями.
export function getAllExercises({ exerciseOverrides = {}, customExercises = [] } = {}) {
  const overrides = exerciseOverrides && typeof exerciseOverrides === 'object' ? exerciseOverrides : {};

  const base = EXERCISES.map((exercise) => applyExerciseOverride(exercise, overrides[exercise.id]));

  const custom = (Array.isArray(customExercises) ? customExercises : [])
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const exercise = buildCustomExercise(raw);
      return applyExerciseOverride(exercise, overrides[exercise.id]);
    })
    .filter(Boolean);

  return [...base, ...custom];
}

export function matchesProfile(exercise, profile = 'all', includeExtraBlock = true) {
  if (!exercise) return false;
  if (!includeExtraBlock && exercise.isExtraBlock) return false;
  const profiles = Array.isArray(exercise.profiles) ? exercise.profiles : ['all'];
  return profiles.includes(profile);
}

// Возвращает упражнения для выбранного профиля тренировки.
// profiles: ['all', ...] — 'all' означает, что упражнение входит в полный комплекс.
export function getActiveExercises({
  profile = 'all',
  includeExtraBlock = true,
  exerciseOverrides = {},
  customExercises = []
} = {}) {
  return getAllExercises({ exerciseOverrides, customExercises }).filter((exercise) =>
    matchesProfile(exercise, profile, includeExtraBlock)
  );
}

export const DAILY_HABITS = [
  {
    id: 'neck_control',
    label: 'Контроль «компьютерной шеи» (макушкой вверх, подбородок слегка назад)'
  },
  {
    id: 'sleep_posture',
    label: 'Сон на ровном матрасе и невысокой подушке'
  },
  {
    id: 'evening_decompression',
    label: 'Вечерняя разгрузка спины перед сном'
  }
];
