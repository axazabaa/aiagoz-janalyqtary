import { DEMO_FROM } from "@/lib/demo";
import type { Reader } from "@/server/db/schema-posts";
import type { PostInput } from "@/server/posts/validation";
import { addPost, bill, decide, settle } from "./flow";
import type { Data } from "./store";

/** Выдуманный читатель. Телефона у него нет, чтобы никто не позвонил чужому человеку. */
function person(data: Data, name: string): Reader {
  const reader: Reader = { id: crypto.randomUUID(), phone: "үлгі", name, isBlocked: false, consentAt: new Date(), createdAt: new Date() };
  data.readers.push(reader);
  return reader;
}

type Example = Pick<PostInput, "rubric" | "title" | "text" | "contactName"> & Partial<PostInput>;
const draft = (input: Example): PostInput => ({ price: null, priceNote: null, place: "Аягөз", contactPhone: "", sourceUrl: null, video: null, photos: [], ...input });

/** Всё, что связано с объявлением, произошло раньше на столько-то минут. */
function age(data: Data, postId: string, minutes: number): void {
  const back = <T extends Date | null>(moment: T) => (moment ? new Date(moment.getTime() - minutes * 60_000) : moment) as T;
  for (const post of data.posts) {
    if (post.id === postId) Object.assign(post, { createdAt: back(post.createdAt), updatedAt: back(post.updatedAt), publishedAt: back(post.publishedAt), expiresAt: back(post.expiresAt) });
  }
  for (const row of [...data.messages, ...data.checks, ...data.reports]) if (row.postId === postId) row.createdAt = back(row.createdAt);
  for (const order of data.orders) if (order.postId === postId) Object.assign(order, { createdAt: back(order.createdAt), paidAt: back(order.paidAt) });
}

/**
 * С чего начинается панель в показательной версии: несколько выдуманных объявлений, счетов и писем.
 * Мнение модератора под ними не написано заранее, его дают те же правила, что и на сайте.
 */
export function example(): Data {
  const data: Data = { readers: [], me: null, code: null, posts: [], photos: [], messages: [], checks: [], orders: [], letters: [], reports: [], samples: true, lastNumber: DEMO_FROM, lastId: 0 };

  const sewing = addPost(data, person(data, "Айгүл"), draft({ rubric: "qyzmet", title: "Перде мен көйлек тігемін", text: "Сырт киімнің сыдырмасын ауыстырамын, етегін қысқартамын. Өлшемін үйге келіп аламын, дайын болғанда хабарласамын.", priceNote: "negotiable", contactName: "Айгүл", photos: ["/media/seed/tigin.webp"] }));
  age(data, sewing.id, 25);

  const scam = addPost(data, person(data, "Марат"), draft({ rubric: "jumys", title: "Үйден шықпай күніне 50 000 теңге", text: "Оңай жұмыс, тәжірибе керек емес. Бастау үшін алдын ала төлем аударасыз, қалғанын жазысқанда айтамын.", price: 50000, contactName: "Марат" }));
  age(data, scam.id, 70);

  const sheep = addPost(data, person(data, "Серік"), draft({ rubric: "satu", title: "Он бас тоқты сатамын", text: "Биылғы төлдер, егілген, күйі жақсы. Ауылға келіп көріп алуға болады, жеткізуін бөлек келісеміз.", price: 45000, place: "Мамырсу ауылы", contactName: "Серік" }));
  const claimed = bill(data, sheep.id, "d3", "kaspi", "");
  if (typeof claimed === "object") claimed.status = "claimed";
  age(data, sheep.id, 130);

  const nanny = addPost(data, person(data, "Динара"), draft({ rubric: "jumys", title: "Бала күтушісі керек", text: "Екі жасар балаға күндіз қарайтын адам іздейміз. Таңғы тоғыздан кешкі алтыға дейін, сенбі мен жексенбі демалыс.", price: 130000, contactName: "Динара" }));
  const paid = bill(data, nanny.id, "d5", "halyk", "");
  if (typeof paid === "object") {
    paid.isTest = false;
    settle(data, paid.id);
  }
  Object.assign(nanny, { views: 46, phoneViews: 7, contactPhone: null });
  data.reports.push({ id: ++data.lastId, postId: nanny.id, reason: "Нөмірін ашсам, ештеңе жазылмаған. Тексеріп беріңізші.", resolvedAt: null, createdAt: new Date() });
  age(data, nanny.id, 300);

  const cards = addPost(data, person(data, "Болат"), draft({ rubric: "habar", title: "Кітап клубына шақырамыз", text: "Әр жұма күні кешкі алтыда кітапханада жиналып, оқыған кітабымызды талқылаймыз. Келем деушілер жаза берсін.", contactName: "Болат", photos: ["/media/seed/madeniet-uii.webp"] }));
  decide(data, cards.number, "approve", "", cards.updatedAt.getTime());
  age(data, cards.id, 1500);

  const letter = (minutes: number, kind: "news" | "question" | "ad", name: string, text: string) =>
    data.letters.push({ id: ++data.lastId, kind, name, contact: "үлгі", text, photo: null, doneAt: null, createdAt: new Date(Date.now() - minutes * 60_000) });
  letter(40, "ad", "Гүлнар", "Дүкенімізді жарнамалағымыз келеді. Басты беттегі орынның бір айға бағасы қанша және сурет қандай көлемде болуы керек?");
  letter(210, "question", "Ерлан", "Газеттің былтырғы сандарын сайттан оқуға бола ма? Мектеп мұражайына керек еді.");

  for (const post of data.posts) post.contactPhone = null;
  return data;
}
