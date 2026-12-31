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
};

export type Review = { verdict: "ok" | "fix" | "editor"; items: CheckItem[] };

const normal = (value: string) => ` ${value.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, " ")} `;
const mentions = (text: string, words: string[]) => words.some((word) => text.includes(` ${word}`));

const SCAM = ["алдын ала төле", "алдын ала аудар", "аванс", "предоплат", "карта нөмір", "картаның нөмір", "номер карты", "cvv", "смс код", "sms код", "код из смс", "пин код", "казино", "ставка", "букмекер", "тез байы", "ұтып ал", "ұтысқа", "100% табыс", "100% кепіл", "гарантированный доход", "данные карты", "быстрый заработок", "легкий заработок", "лёгкий заработок", "100% доход", "пирамида"];
const HEALTH = ["емдейді", "емдейм", "емдеп", "жазып жіберем", "айықтыра", "дәрісіз", "вылеч", "лечит", "излеч", "исцел", "без лекарств"];
const BANNED = ["есірткі", "марихуана", "насыбай", "насвай", "снюс", "қару", "оқ дәрі", "пистолет", "мылтық", "арақ ", "арағ", "темекі", "вейп", "наркот", "оружие", "ружь", "патрон", "водк", "самогон", "сигарет", "интим", "эскорт", "эротик"];
const CLAIM = ["қайтыс", "қаза ", "апат", "өрт", "жарылыс", "ұсталды", "сотталды", "жемқор", "ұрла", "пара ал", "әкім", "депутат", "полиция", "авари", "пожар", "погиб", "взрыв", "задержан", "осужд", "коррупц", "украл", "взятк", "аким", "полици"];

export const mentionsPrice = (text: string) =>
  /\d[\d\s.,]*\s*(₸|тг|теңге|тенге|мың|тыс)/i.test(text) || /келісім бойынша|келісеміз|тегін|договорн|договорим|бесплатн/i.test(text);

export function reviewByRules(post: Draft): Review {
  const all = `${post.title}. ${post.text}`;
  const text = normal(all);
  const items: CheckItem[] = [];
  const add = (id: string, level: CheckItem["level"], kk: string, ru: string) => items.push({ id, level, kk, ru });

  if (post.text.trim().length < 30) {
    add("short", "fix", "Мәтін қысқа. Не, қайда, қашан деген сұраққа жауап қосыңыз.", "Текст короткий. Добавьте, что, где и когда.");
  }

  const letters = all.replace(/[^\p{L}]/gu, "");
  if (letters.length > 12 && letters.replace(/[^\p{Lu}]/gu, "").length / letters.length > 0.6) {
    add("caps", "fix", "Мәтін түгел бас әріппен жазылған. Кәдімгі жазуға ауыстырайын ба? «Иә» деп жауап беріңіз.", "Весь текст набран заглавными. Переписать обычными буквами? Ответьте «да».");
  }

  if (/(?:\d[ -]?){16}/.test(all) || /(?<!\d)\d{12}(?!\d)/.test(all)) {
    add("private", "fix", "Мәтінде карта нөмірі немесе ЖСН тұр. Оны алып тастаңыз, бәріне көрініп қалады.", "В тексте номер карты или ИИН. Уберите его, иначе увидят все.");
  }

  if (findPostRubric(post.rubric)?.price && post.price === null && !post.priceNote && !mentionsPrice(all)) {
    const salary = post.rubric === "jumys";
    add(
      "price",
      "fix",
      salary ? "Жалақысы көрсетілмеген. Қанша екенін осында жазыңыз, өзім қосамын." : "Бағасы көрсетілмеген. Қанша екенін осында жазыңыз, өзім қосамын.",
      salary ? "Не указана зарплата. Напишите сумму здесь, я добавлю сам." : "Не указана цена. Напишите её здесь, я добавлю сам.",
    );
  }

  if (mentions(text, CLAIM) && !post.sourceUrl && post.rubric === "habar") {
    add("claim", "fix", "Мұнда тексеруді қажет ететін оқиға немесе лауазымды адам аталған. Дереккөздің сілтемесін жіберіңіз.", "Здесь происшествие или должностное лицо, это нужно проверить. Пришлите ссылку на источник.");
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
  if (post.hasVideo) add("video", "editor", "Бейнені редактор көреді.", "Видео посмотрит редактор.");
  if (!post.photos && !post.hasVideo) {
    add("photo", "tip", "Сурет жоқ. Суреті бар жазбаны тезірек байқайды, бірақ бұл міндетті емес.", "Нет фото. С фото замечают быстрее, но это необязательно.");
  }

  const verdict = items.some((item) => item.level === "fix") ? "fix" : items.some((item) => item.level === "editor") ? "editor" : "ok";
  return { verdict, items };
}

export type Patch = Partial<Pick<Post, "title" | "text" | "price" | "priceNote" | "sourceUrl">>;
export type Reply = { kk: string; ru: string; patch?: Patch };

const sentenceCase = (value: string) =>
  value.toLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

export function parseAmount(message: string): number | null {
  const match = message.match(/\d[\d\s.,]*/);
  if (!match) return null;
  const thousands = /мың|тыс/i.test(message);
  const raw = match[0].trim();
  // «1.5 мың» – дробь, «1.500» – разделитель тысяч.
  const value = thousands ? Number(raw.replace(/\s/g, "").replace(",", ".")) * 1000 : Number(raw.replace(/[\s.,]/g, ""));
  return Number.isFinite(value) && value >= 0 && value <= 2_000_000_000 ? Math.round(value) : null;
}

/** Ответ на сообщение автора без ИИ: понимает цену, ссылку, согласие и частые вопросы. */
export function replyByRules(message: string, post: Draft, review: Review): Reply {
  const text = normal(message);
  const open = (id: string) => review.items.some((item) => item.id === id && item.level === "fix");
  const url = message.match(/https?:\/\/[^\s]+\.[^\s]+/i)?.[0];

  if (url && open("claim")) return { kk: "Сілтемені жазбаға тіркедім.", ru: "Ссылку прикрепил.", patch: { sourceUrl: url.slice(0, 500) } };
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
    const amount = parseAmount(message);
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
  return {
    kk: "Мұны түсінбедім. Мәтінді «Түзету» батырмасымен өзгертуге болады, ал сұрағыңыз редакторға да көрінеді.",
    ru: "Не понял. Текст можно изменить кнопкой «Исправить», а ваш вопрос увидит и редактор.",
  };
}
