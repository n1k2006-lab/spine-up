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
    steps: [
      'Положи кончики пальцев на скулы и круговыми движениями промассируй жевательные мышцы.',
      'Приоткрой рот так, чтобы челюсть не щёлкала, и расслабь язык у нижних зубов.',
      'Сделай медленный вдох носом и длинный выдох через рот, отпуская зажим челюсти.',
      'Заверши мягким поглаживанием от скул к вискам и вниз по боковой поверхности шеи.'
    ],
    tip: 'Держи зубы разомкнутыми, а губы сомкнутыми — это физиологически спокойное положение челюсти.'
  }
];

// Возвращает упражнения для выбранного профиля тренировки.
// profiles: ['all', ...] — 'all' означает, что упражнение входит в полный комплекс.
export function getActiveExercises({ profile = 'all', includeExtraBlock = true } = {}) {
  return EXERCISES.filter((exercise) => {
    if (!includeExtraBlock && exercise.isExtraBlock) return false;
    const profiles = Array.isArray(exercise.profiles) ? exercise.profiles : ['all'];
    return profiles.includes(profile);
  });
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
