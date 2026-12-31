import type { ads, historyEvents, OpeningHours, places, services } from "../schema";

export const RUBRICS = [
  { slug: "aqparat", nameKk: "Ақпарат", nameRu: "Новости", masthead: "Aqparattar" },
  { slug: "audan-tynysy", nameKk: "Аудан тынысы", nameRu: "Жизнь района", masthead: "Aýdan tynysy" },
  { slug: "enbek-adamy", nameKk: "Еңбек адамы", nameRu: "Человек труда", masthead: "Eńbek adamy" },
  { slug: "ruhaniat", nameKk: "Руханият", nameRu: "Культура", masthead: "Rýhanıat" },
  { slug: "sport", nameKk: "Спорт", nameRu: "Спорт", masthead: "Sport" },
  { slug: "tarih", nameKk: "Тарих", nameRu: "История", masthead: "Tarıh" },
  { slug: "ar-tarap", nameKk: "Әр тарап", nameRu: "Разное", masthead: "Är tarap" },
];

export const ISSUES = [
  { number: 53, totalNumber: 11050, publishedOn: "2026-12-26", cover: "nomir-53" },
  { number: 52, totalNumber: 11049, publishedOn: "2026-12-12", cover: "nomir-52" },
];

type PlaceSeed = Omit<typeof places.$inferInsert, "id" | "sort">;
const daily = (opens: string, closes: string): OpeningHours => ({ "*": [opens, closes] });

/** Открытая карта, 12 декабря 2026 года (данные из согласованного демо). */
export const PLACES: PlaceSeed[] = [
  { kind: "food", name: "Истамбул", typeKk: "Мейрамхана", typeRu: "Ресторан", addressKk: "Абай бульвары маңы", addressRu: "Рядом с бульваром Абая", hours: { "*": ["08:30", "22:30"], "3": ["10:00", "23:00"], "4": ["10:00", "23:00"] }, lat: 47.96807, lng: 80.42142 },
  { kind: "food", name: "Дастархан", typeKk: "Отбасылық кафе", typeRu: "Семейное кафе", addressKk: "Ақтамберді даңғылы, 28", addressRu: "Проспект Актамберды, 28", phone: "+77074919093", hours: daily("11:00", "02:00"), lat: 47.96183, lng: 80.43195 },
  { kind: "food", name: "Chokolate", typeKk: "Кафе", typeRu: "Кафе", addressKk: "Ақтамберді даңғылы, 58", addressRu: "Проспект Актамберды, 58", hours: daily("09:00", "01:00"), lat: 47.96315, lng: 80.42665 },
  { kind: "food", name: "Еркебұлан-2", typeKk: "Асхана", typeRu: "Столовая", addressKk: "Ақтамберді даңғылы", addressRu: "Проспект Актамберды", hours: daily("08:00", "23:00"), lat: 47.96236, lng: 80.43 },
  { kind: "food", name: "Qulpynai family", typeKk: "Кафе", typeRu: "Кафе", addressKk: "Абай бульвары, 30А", addressRu: "Бульвар Абая, 30А", phone: "+77011416124", hours: daily("10:00", "23:00"), lat: 47.96689, lng: 80.43144 },
  { kind: "food", name: "Kemel", typeKk: "Мейрамхана", typeRu: "Ресторан", addressKk: "Оразалин көшесі, 21", addressRu: "Улица Оразалина, 21", phone: "+77002009014", hours: daily("11:00", "00:00"), lat: 47.96527, lng: 80.4154 },
  { kind: "food", name: "Dana", typeKk: "Фастфуд", typeRu: "Фастфуд", addressKk: "Бауыржан Момышұлы көшесі, 79", addressRu: "Улица Бауыржана Момышулы, 79", phone: "+77754504784", hours: { always: true }, lat: 47.96484, lng: 80.43552 },
  { kind: "food", name: "Арлан", typeKk: "Мейрамхана", typeRu: "Ресторан", addressKk: "Абай бульвары", addressRu: "Бульвар Абая", hours: daily("11:00", "00:00"), lat: 47.96718, lng: 80.42098 },
  { kind: "food", name: "Неаполь", typeKk: "Пиццерия", typeRu: "Пиццерия", addressKk: "Ақтамберді даңғылы", addressRu: "Проспект Актамберды", phone: "+77752482827", lat: 47.96204, lng: 80.43112 },
  { kind: "food", name: "Қазына", typeKk: "Кофехана", typeRu: "Кофейня", addressKk: "Қала орталығы", addressRu: "Центр города", lat: 47.96243, lng: 80.4393 },
  { kind: "food", name: "Битан тау", typeKk: "Балмұздақ кафесі", typeRu: "Кафе-мороженое", addressKk: "А-350 тасжолы бойы", addressRu: "Трасса А-350", lat: 47.97831, lng: 80.42176 },
  { kind: "mosque", name: "Аягөз орталық мешіті", addressKk: "Ақтамберді даңғылы, 28", addressRu: "Проспект Актамберды, 28", phone: "+77223731177", lat: 47.96139, lng: 80.4303 },
  { kind: "mosque", name: "Гагарин көшесіндегі мешіт", addressKk: "Гагарин көшесі, 261", addressRu: "Улица Гагарина, 261", lat: 47.97658, lng: 80.44799 },
  { kind: "mosque", name: "Қазығұл мешіті", addressKk: "Қаланың оңтүстік-батысы", addressRu: "Юго-запад города", lat: 47.95168, lng: 80.38557 },
];

export const HISTORY: (typeof historyEvents.$inferInsert)[] = [
  { year: 1930, name: "Жаңа ауыл", textKk: "4 қазанда Аягөз аудандық газетінің тұңғыш саны шықты. Жыл соңына дейін 14 саны 400 данамен басылды. Бірінші редакторы Мұқсын Қордабаев.", textRu: "4 октября вышел первый номер районной газеты. До конца года напечатали 14 номеров по 400 экземпляров. Первым редактором был Муксын Кордабаев." },
  { year: 1955, name: "Жаңа өмір", textKk: "17 қарашадан бастап газет қазақша және орысша шыға бастады.", textRu: "С 17 ноября газета стала выходить на казахском и русском." },
  { year: 1959, name: "Коммунизм туы", textKk: "Қазақша басылымның аты үш жылға өзгерді.", textRu: "Казахское издание сменило название на три года." },
  { year: 1962, name: "Алға", textKk: "10 мамырдан бастап «Алға» – «Вперед» деген атпен шықты. Бұл ат 1994 жылға дейін сақталды.", textRu: "С 10 мая газета выходила под названием «Алға» – «Вперед». Оно сохранилось до 1994 года." },
  { year: 1994, name: "Аякөз", textKk: "Қаржы тапшы кезде аудан жаңалықтары «Семей таңының» бір бетіне сыйды.", textRu: "Денег не хватало, и новости района умещались на одной странице газеты «Семей таңы»." },
  { year: 1996, name: "Аягөз жаңалықтары", textKk: "26 ақпанда газет өз алдына қайта шықты. Қазіргі аты содан бері келеді.", textRu: "26 февраля газета снова стала выходить сама. С тех пор носит нынешнее имя." },
];

/** Витрина: что есть на сайте и куда ведёт. */
export const SERVICES: (typeof services.$inferInsert)[] = [
  { slug: "news", status: "active", href: "/janalyq", nameKk: "Жаңалықтар мен рубрикалар", nameRu: "Новости и рубрики", textKk: "Газеттің жеті рубрикасы, әр нөмірдің мақалалары және іздеу.", textRu: "Семь рубрик газеты, статьи каждого номера и поиск по ним." },
  { slug: "bilingual", status: "active", href: "/janalyq", nameKk: "Қазақша және орысша", nameRu: "На казахском и русском", textKk: "Тілді кез келген бетте ауыстыруға болады, сол мақала екінші тілде ашылады.", textRu: "Язык меняется на любой странице, и открывается та же статья на другом языке." },
  { slug: "directory", status: "active", href: "/anyqtamalyq", nameKk: "Қала анықтамалығы", nameRu: "Городской справочник", textKk: "Кафе мен мешіттер: мекенжайы, телефоны, қазір ашық па.", textRu: "Кафе и мечети: адрес, телефон и открыто ли прямо сейчас." },
  { slug: "prayer", status: "active", href: "/anyqtamalyq#namaz", nameKk: "Намаз уақыты", nameRu: "Время намаза", textKk: "Аягөзге арналған кесте және келесі намазға дейінгі уақыт.", textRu: "Расписание для Аягоза и сколько осталось до следующего намаза." },
  { slug: "history", status: "active", href: "/tarih", nameKk: "Өлке мен газет тарихы", nameRu: "История края и газеты", textKk: "1930 жылдан бергі алты ат және Қозы Көрпеш – Баян сұлу кесенесі.", textRu: "Шесть имён газеты с 1930 года и мавзолей Козы Корпеш – Баян сулу." },
  { slug: "ads", status: "active", href: "/qyzmetter#jarnama", nameKk: "Сайттағы жарнама", nameRu: "Реклама на сайте", textKk: "Басты бетте және мақала ішінде орын бар. Редакцияға хабарласыңыз.", textRu: "Места на главной и внутри статей. Напишите в редакцию." },
  { slug: "posts", status: "active", href: "/jazbalar", nameKk: "Оқырман жазбасы", nameRu: "Объявления читателей", textKk: "Сату, қызмет, жұмыс, құттықтау. Мәтін мен фотоны телефоннан жібересіз.", textRu: "Продажа, услуги, работа, поздравления. Текст и фото отправляете с телефона." },
  { slug: "moderator", status: "active", href: "/ereje", nameKk: "Жазба модераторы", nameRu: "Модератор объявлений", textKk: "Жазбаны жарияланғанға дейін тексеріп, нені түзету керегін айтады. Күмәндісін редактор шешеді.", textRu: "Проверяет объявление до публикации и подсказывает, что исправить. Спорное решает редактор." },
  { slug: "qr", status: "active", href: "/jazba-beru", nameKk: "QR арқылы төлем", nameRu: "Оплата по QR", textKk: "Kaspi немесе Halyk қосымшасымен сканерлейсіз. Ақша бірден газеттің шотына түседі.", textRu: "Сканируете приложением Kaspi или Halyk. Деньги идут сразу на счёт газеты." },
  { slug: "diaspora", status: "active", href: "/jerlester", nameKk: "Алыстағы жерлестер", nameRu: "Земляки вдали от дома", textKk: "Басқа қалада не шетелде тұратындардың хаттары мен бейнелері.", textRu: "Письма и видео тех, кто живёт в другом городе или за границей." },
];

/** Пример: собственная реклама газеты. Партнёрские объявления редакция добавит в панели. */
export const ADS: (typeof ads.$inferInsert)[] = [
  { slot: "home_wide", advertiser: "Аягөз жаңалықтары", titleKk: "Келесі нөмір 16 қаңтарда шығады", titleRu: "Следующий номер выйдет 16 января", textKk: "Жарнама мен хабарландыруды редакцияға алдын ала жіберіңіз.", textRu: "Рекламу и объявления присылайте в редакцию заранее.", startsOn: "2026-12-26", endsOn: "2027-01-16" },
];
