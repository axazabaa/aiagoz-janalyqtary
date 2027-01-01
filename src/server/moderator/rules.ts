import { findPostRubric } from "@/lib/post-rubrics";
import type { CheckItem, Post } from "../db/schema-posts";

/**
 * Обычные правила без ИИ. Работают всегда и бесплатно, ИИ подключается после них.
 *   fix    – автор должен исправить
 *   editor – решает человек
 *   tip    – совет, публикации не мешает
 */
export type Draft = Pick<Post, "rubric" | "title" | "text" | "price" | "priceNote" | "sourceUrl"> & {
  photos: number;
  hasVideo: boolean;
  /** Номер такого же объявления, если оно уже есть. */
  repeats?: number | null;
};

export type Review = { verdict: "ok" | "fix" | "editor"; items: CheckItem[] };

/** Слова и имена, которые начинаются так же, как тревожные: «апатай», Әкімбек, Акимов. */
const INNOCENT = / (?:апатай|әкім(?:бек|жан|хан|ғали|тай|баев|ов)|аким(?:бек|жан|хан|ов)|патронаж)\p{L}*/gu;

const normal = (value: string) => ` ${value.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ")} `;
const mentions = (text: string, words: string[]) => words.some((word) => text.includes(` ${word}`));

const SCAM = ["алдын ала төле", "алдын ала аудар", "аванс", "предоплат", "карта нөмір", "картаның нөмір", "номер карты", "cvv", "смс код", "sms код", "код из смс", "пин код", "казино", "ставка", "букмекер", "тез байы", "ұтып ал", "ұтысқа", "100% табыс", "100% кепіл", "гарантированный доход", "данные карты", "быстрый заработок", "легкий заработок", "лёгкий заработок", "100% доход", "пирамида"];
const HEALTH = ["емдейді", "емдейм", "емдеп", "жазып жіберем", "айықтыра", "дәрісіз", "вылеч", "лечит", "излеч", "исцел", "без лекарств"];
const BANNED = ["есірткі", "марихуана", "насыбай", "насвай", "снюс", "қару", "оқ дәрі", "пистолет", "мылтық", "арақ ", "арағ", "темекі", "вейп", "наркот", "оружие", "ружь", "патрон", "водк", "самогон", "сигарет", "интим", "эскорт", "эротик"];
const CLAIM = ["қайтыс", "қаза ", "апат", "өрт", "жарылыс", "ұсталды", "сотталды", "жемқор", "ұрла", "пара ал", "әкім", "депутат", "авари", "пожар", "погиб", "взрыв", "задержан", "осужд", "коррупц", "украл", "взятк", "аким", "полици"];
const SELLS = ["сатамын", "сатылады", "сатам", "жалға", "арзан", "жеткіземін", "тапсырыс қабылда", "продам", "продаю", "прода", "куплю", "сдам", "сдаю", "аренд", "услуг", "скидк", "заказ"];

const LINK = /https?:\/\/|www\.|(?<![@\w-])[a-z0-9-]+\.(?:kz|ru|com|net|org|info|me|site|online|shop|xyz|top)(?![\w-])/i;
const UNITS = "млн|миллион|мың|тыс";
const CURRENCY = "₸|тг|теңге|тенге";

export const mentionsPrice = (text: string) =>
  new RegExp(`\\d[\\d\\s.,]*\\s*(${CURRENCY}|${UNITS})`, "i").test(text) || /келісім бойынша|келісеміз|тегін|договорн|договорим|бесплатн/i.test(text);

/** ИИН начинается с даты рождения: так он не путается с номером договора и БИН. */
const hasIin = (text: string) =>
  [...text.matchAll(/(?<!\d)\d{12}(?!\d)/g)].some(([digits]) => {
    const month = Number(digits.slice(2, 4));
    const day = Number(digits.slice(4, 6));
    return month >= 1 && month <= 12 && day >= 1 && day <= 31 && Number(digits[6]) <= 6;
  });

/** Ровно 16 цифр подряд. Два телефона, записанные через пробел, длиннее и сюда не попадают. */
const hasCard = (text: string) => /(?<!\d)(?<!\d[ -])(?:\d[ -]?){15}\d(?![ -]?\d)/.test(text);

export function reviewByRules(post: Draft): Review {
  const all = `${post.title}. ${post.text}`;
  const text = normal(all).replace(INNOCENT, " ");
  const rubric = findPostRubric(post.rubric);
  const items: CheckItem[] = [];
  const add = (id: string, level: CheckItem["level"], kk: string, ru: string) => items.push({ id, level, kk, ru });

  if (post.text.trim().length < 30) {
    add("short", "fix", "Мәтін қысқа. Не, қайда, қашан деген сұраққа жауап қосыңыз.", "Текст короткий. Добавьте, что, где и когда.");
  }

  const letters = all.replace(/[^\p{L}]/gu, "");
  if (letters.length > 12 && letters.replace(/[^\p{Lu}]/gu, "").length / letters.length > 0.6) {
    add("caps", "fix", "Мәтін түгел бас әріппен жазылған. Кәдімгі жазуға ауыстырайын ба? «Иә» деп жауап беріңіз.", "Весь текст набран заглавными. Переписать обычными буквами? Ответьте «да».");
  }

  if (hasCard(all) || hasIin(all)) {
    add("private", "fix", "Мәтінде карта нөмірі немесе ЖСН тұр. Оны алып тастаңыз, бәріне көрініп қалады.", "В тексте номер карты или ИИН. Уберите его, иначе увидят все.");
  }

  if (rubric?.price && post.price === null && !post.priceNote && !mentionsPrice(all)) {
    const salary = post.rubric === "jumys";
    add(
      "price",
      "fix",
      salary ? "Жалақысы көрсетілмеген. Қанша екенін осында жазыңыз, өзім қосамын." : "Бағасы көрсетілмеген. Қанша екенін осында жазыңыз, өзім қосамын.",
      salary ? "Не указана зарплата. Напишите сумму здесь, я добавлю сам." : "Не указана цена. Напишите её здесь, я добавлю сам.",
    );
  }

  if (mentions(text, CLAIM) && !post.sourceUrl && post.rubric === "habar") {
    add("claim", "fix", "Мұнда тексеруді қажет ететін оқиға немесе лауазымды адам аталған. Дереккөздің сілтемесін жіберіңіз. Сілтеме болмаса, солай деп жазыңыз, редактор қарайды.", "Здесь происшествие или должностное лицо, это нужно проверить. Пришлите ссылку на источник. Если её нет, так и напишите, посмотрит редактор.");
  } else if (mentions(text, CLAIM)) {
    add("claim", "editor", "Оқиға немесе лауазымды адам аталған, дерегін редактор тексереді.", "Упомянуто происшествие или должностное лицо, факты проверит редактор.");
  }

  if (mentions(text, SCAM)) {
    add("scam", "editor", "Алдын ала ақша, карта немесе оңай табыс туралы сөз бар. Мұндай жазбаны редактор қарайды.", "Есть слова о предоплате, картах или лёгком заработке. Такое смотрит редактор.");
  }
  if (mentions(text, HEALTH)) {
    add("health", "editor", "Емдеу туралы уәде бар. Дәлелін редактор тексереді.", "Есть обещание вылечить. Доказательства проверит редактор.");
  }
  if (mentions(text, BANNED)) {
    add("banned", "editor", "Сатуға тыйым салынуы мүмкін зат аталған. Редактор шешеді.", "Упомянуто то, что может быть запрещено к продаже. Решит редактор.");
  }
  if (rubric?.free && (mentions(text, SELLS) || new RegExp(`\\d\\s*(${CURRENCY})`, "i").test(all))) {
    add("free-ad", "editor", "Тегін бөлімдегі мәтін сату не қызмет туралы сияқты. Редактор қарайды.", "Текст в бесплатном разделе похож на продажу или услугу. Посмотрит редактор.");
  }
  if (LINK.test(all)) {
    add("link", "editor", "Мәтінде сілтеме бар, қайда апаратынын редактор тексереді.", "В тексте есть ссылка, куда она ведёт, проверит редактор.");
  }
  if (post.repeats) {
    add("repeat", "editor", `Дәл осындай мәтін № ${post.repeats} жазбада бар. Редактор қарайды.`, `Такой же текст уже есть в объявлении № ${post.repeats}. Посмотрит редактор.`);
  }
  if (post.hasVideo) add("video", "editor", "Бейнені редактор көреді.", "Видео посмотрит редактор.");
  if (!post.photos && !post.hasVideo) {
    add("photo", "tip", "Сурет жоқ. Суреті бар жазбаны тезірек байқайды, бірақ бұл міндетті емес.", "Нет фото. С фото замечают быстрее, но это необязательно.");
  }

  const verdict = items.some((item) => item.level === "fix") ? "fix" : items.some((item) => item.level === "editor") ? "editor" : "ok";
  return { verdict, items };
}

export type Patch = Partial<Pick<Post, "title" | "text" | "price" | "priceNote" | "sourceUrl">>;
/** escalate – модератор не договорился с автором, дальше смотрит редактор. */
export type Reply = { kk: string; ru: string; patch?: Patch; escalate?: boolean };

const sentenceCase = (value: string) =>
  value.toLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

const MULTIPLIER: Record<string, number> = { млн: 1_000_000, миллион: 1_000_000, мың: 1_000, тыс: 1_000 };
const MAX_AMOUNT = 2_000_000_000;

/**
 * Сумма из живой речи: «1 500 теңге», «4,5 млн», «2 млн 300 мың», «80 тыс».
 * Число с единицей важнее остальных: в «2 бөлмелі пәтер 12 млн» цена – двенадцать миллионов.
 */
export function parseAmount(message: string): number | null {
  const pattern = new RegExp(`(\\d[\\d\\s.,]*)(?:(${UNITS})\\p{L}*\\.?)?\\s*(${CURRENCY})?`, "giu");
  const found = [...message.matchAll(pattern)].flatMap((match) => {
    const raw = (match[1] ?? "").trim();
    const unit = match[2]?.toLowerCase();
    // «1,5 мың» – дробь, «1.500» без единицы – разделитель тысяч.
    const value = unit ? Number(raw.replace(/\s/g, "").replace(",", ".").replace(/[.,]$/, "")) * (MULTIPLIER[unit] ?? 1) : Number(raw.replace(/[\s.,]/g, ""));
    return Number.isFinite(value) && value >= 0 && value <= MAX_AMOUNT ? [{ value, unit, currency: Boolean(match[3]) }] : [];
  });
  if (!found.length) return null;

  const first = found.findIndex((item) => item.unit);
  if (first >= 0) {
    const main = found[first]!;
    const rest = found[first + 1];
    const sum = MULTIPLIER[main.unit ?? ""] === 1_000_000 && rest?.unit && MULTIPLIER[rest.unit] === 1_000 ? main.value + rest.value : main.value;
    return sum <= MAX_AMOUNT ? Math.round(sum) : null;
  }
  return found.find((item) => item.currency)?.value ?? Math.max(...found.map((item) => item.value));
}

/** «80–100 мың», «200 000 – 250 000»: одной цифрой это не записать, поэтому диапазон остаётся словами. */
export function findRange(message: string): string | null {
  const number = `\\d[\\d\\s.,]*(?:(?:${UNITS})\\p{L}*\\.?)?`;
  const match =
    message.match(new RegExp(`${number}\\s*[-–—]\\s*${number}\\s*(?:${CURRENCY})?`, "iu"))?.[0].trim() ?? null;
  if (!match) return null;
  const marked = new RegExp(`${UNITS}|${CURRENCY}`, "i").test(match);
  const long = /\d[\d\s]{3,}\s*[-–—]\s*\d[\d\s]{3,}/.test(match);
  if (!marked && !long) return null;
  return marked ? match : `${match} ₸`;
}

const isKazakh = (text: string) => /[әғқңөұүһі]/i.test(text);
const HUMAN = ["редактор", "оператор", "менеджер", "адаммен", "человек"];

/**
 * Ответ на сообщение автора без ИИ: понимает цену, ссылку, согласие и частые вопросы.
 * tries – сколько раз автор уже отвечал. Если договориться не вышло, объявление уходит редактору.
 */
export function replyByRules(message: string, post: Draft, review: Review, tries = 0): Reply {
  const text = normal(message);
  const open = (id: string) => review.items.some((item) => item.id === id && item.level === "fix");
  const url = message.match(/https?:\/\/[^\s]+\.[^\s]+/i)?.[0];

  if (url && open("claim")) return { kk: "Сілтемені жазбаға тіркедім.", ru: "Ссылку прикрепил.", patch: { sourceUrl: url.slice(0, 500) } };
  if (mentions(text, HUMAN)) return { kk: "Жақсы, редакторды шақырдым.", ru: "Хорошо, позвал редактора.", escalate: true };
  if (open("caps") && mentions(text, ["иә", "ия", "ауыстыр", "да ", "замен", "хорошо", "жарайды", "болады"])) {
    return {
      kk: "Кәдімгі жазуға ауыстырдым. Жалқы есімдерді қарап шығыңыз.",
      ru: "Переписал обычными буквами. Проверьте имена и названия.",
      patch: { title: sentenceCase(post.title), text: sentenceCase(post.text) },
    };
  }
  if (open("price") && !mentions(text, ["неге", "почему"])) {
    if (/келіс|договор/i.test(message)) return { kk: "«Келісім бойынша» деп белгіледім.", ru: "Отметил: цена договорная.", patch: { priceNote: "negotiable", price: null } };
    if (/тегін|бесплатн/i.test(message)) return { kk: "«Тегін» деп белгіледім.", ru: "Отметил: бесплатно.", patch: { priceNote: "free", price: null } };
    const range = findRange(message);
    if (range) {
      const label = post.rubric === "jumys" ? { kk: "Жалақысы", ru: "Зарплата" } : { kk: "Бағасы", ru: "Цена" };
      return {
        kk: "Бағасын мәтінге қостым.",
        ru: "Добавил цену в текст.",
        patch: { text: `${post.text.trim()}\n\n${isKazakh(post.text) ? label.kk : label.ru}: ${range}`.slice(0, 3000) },
      };
    }
    const amount = parseAmount(message);
    if (amount === 0) return { kk: "«Тегін» деп белгіледім.", ru: "Отметил: бесплатно.", patch: { priceNote: "free", price: null } };
    if (amount !== null) return { kk: "Бағасын қостым.", ru: "Цену добавил.", patch: { price: amount, priceNote: null } };
  }
  if (mentions(text, ["неге", "не үшін", "почему", "себеб"])) {
    const reasons = review.items.filter((item) => item.level === "fix" || item.level === "editor");
    return reasons.length
      ? { kk: reasons.map((item) => item.kk).join(" "), ru: reasons.map((item) => item.ru).join(" ") }
      : { kk: "Ескертуім жоқ.", ru: "Замечаний нет." };
  }
  if (open("short") && message.trim().length > 12) {
    return { kk: "Жазғаныңызды мәтінге қостым.", ru: "Добавил это в текст.", patch: { text: `${post.text.trim()} ${message.trim()}`.slice(0, 3000) } };
  }
  if (open("claim") || tries >= 1) {
    return { kk: "Жауабыңызды редакторға жібердім, шешімді сол қабылдайды.", ru: "Передал ваш ответ редактору, решит он.", escalate: true };
  }
  return {
    kk: "Мұны түсінбедім. Мәтінді «Түзету» батырмасымен өзгертуге болады немесе тағы бір рет жазыңыз, сонда редакторды шақырамын.",
    ru: "Не понял. Текст можно изменить кнопкой «Исправить» или напишите ещё раз, тогда я позову редактора.",
  };
}
