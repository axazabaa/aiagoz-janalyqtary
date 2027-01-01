import { afterDecision, afterPayment, afterRefund, canPay, type Decision, isFree, isLive, pause } from "@/lib/post-flow";
import { findPostRubric } from "@/lib/post-rubrics";
import type { Order, Post, PostMessage, PostPrice, Reader } from "@/server/db/schema-posts";
import { PRICES as CATALOG } from "@/server/db/seed/posts";
import { handOver, outcome } from "@/server/moderator/outcome";
import { replyByRules, type Reply, reviewByRules } from "@/server/moderator/rules";
import type { PostInput } from "@/server/posts/validation";
import type { Data } from "./store";

/*
 * Путь объявления в показательной версии. Правила те же, что на сервере: модератор, оплата
 * и решения редактора берутся из общих файлов, здесь только запись в браузер.
 */

export const PRICES: PostPrice[] = CATALOG.map((price) => ({ sort: 0, ...price }));
const EDITABLE: Post["status"][] = ["needs_author", "in_review", "awaiting_payment", "published"];
const QR_MINUTES = 20;

const nextId = (data: Data) => ++data.lastId;

export function say(data: Data, postId: string, sender: PostMessage["sender"], textKk: string, textRu: string | null = null): void {
  data.messages.push({ id: nextId(data), postId, sender, textKk, textRu, createdAt: new Date() });
}

const squeeze = (text: string) => text.replace(/\s+/g, " ").toLowerCase();
const repeatOf = (data: Data, post: Post): number | null =>
  data.posts.find((other) => other.id !== post.id && squeeze(other.text) === squeeze(post.text) && (other.status === "published" ? isLive(other) : EDITABLE.includes(other.status)))?.number ?? null;

export function moderate(data: Data, id: string, message?: string): void {
  const post = data.posts.find((item) => item.id === id);
  if (!post) return;
  const photos = data.photos.filter((photo) => photo.postId === id).length;
  const history = data.messages.filter((item) => item.postId === id);
  const withEditor = history.some((item) => item.sender === "editor");
  const draft = () => ({ ...post, photos, hasVideo: Boolean(post.video), repeats: repeatOf(data, post) });

  let review = reviewByRules(draft());
  let reply: Reply | null = null;
  if (message && review.verdict === "fix") {
    reply = replyByRules(message, draft(), review, history.filter((item) => item.sender === "reader").length - 1);
    if (reply.patch) {
      const { price: _price, priceNote: _note, ...words } = reply.patch;
      Object.assign(post, findPostRubric(post.rubric)?.price ? reply.patch : words);
      review = reviewByRules(draft());
    }
  }
  if (reply?.escalate) review = handOver(review);

  // Снимки правила не видят, поэтому объявление с фото всегда одобряет редактор.
  const auto = review.verdict === "ok" && !photos && !withEditor;
  const { next, say: words } = outcome(post, review, reply, { auto, withEditor });
  Object.assign(post, next, { updatedAt: new Date() });
  data.checks.push({ id: nextId(data), postId: id, engine: "rules", verdict: review.verdict, items: review.items, note: null, tokens: null, createdAt: new Date() });
  say(data, id, "moderator", words.kk, words.ru);
}

/* ---------- Автор ---------- */

const mine = (data: Data, reader: Reader, number: number) => data.posts.find((post) => post.number === number && post.readerId === reader.id && EDITABLE.includes(post.status));
const attach = (data: Data, postId: string, paths: string[]) => {
  data.photos = [...data.photos.filter((photo) => photo.postId !== postId), ...paths.map((path, sort) => ({ id: nextId(data), postId, path, credit: null, sort }))];
};

export function addPost(data: Data, reader: Reader, { photos, ...fields }: PostInput): Post {
  const now = new Date();
  const post: Post = {
    ...fields,
    id: crypto.randomUUID(),
    number: ++data.lastNumber,
    readerId: reader.id,
    status: "in_review",
    rejectReason: null,
    publishedAt: null,
    expiresAt: null,
    leftSeconds: 0,
    askedAt: null,
    removedBy: null,
    views: 0,
    phoneViews: 0,
    isSample: false,
    createdAt: now,
    updatedAt: now,
  };
  data.posts.push(post);
  attach(data, post.id, photos);
  const author = data.readers.find((item) => item.id === reader.id);
  if (author) author.name ??= post.contactName;
  moderate(data, post.id);
  return post;
}

export function editPost(data: Data, reader: Reader, number: number, { photos, ...fields }: PostInput): boolean {
  const post = mine(data, reader, number);
  if (!post) return false;
  const kept = pause(post);
  // Бесплатные дни земляков в платный раздел не переходят, сохраняется только оплаченное.
  const paid = data.orders.filter((order) => order.postId === post.id && order.status === "paid").reduce((sum, order) => sum + order.hours * 3600, 0);
  const leftSeconds = isFree(post.rubric) && !isFree(fields.rubric) ? Math.min(kept.leftSeconds, paid) : kept.leftSeconds;
  Object.assign(post, fields, kept, { leftSeconds, status: "in_review", updatedAt: new Date() });
  attach(data, post.id, photos);
  moderate(data, post.id);
  return true;
}

export function answer(data: Data, reader: Reader, number: number, message: string): boolean {
  const post = mine(data, reader, number);
  if (!post) return false;
  say(data, post.id, "reader", message);
  if (post.status === "needs_author") {
    moderate(data, post.id, message);
    return true;
  }
  if (!post.askedAt) say(data, post.id, "moderator", "Хабарыңызды редактор көреді, жауабы осында шығады.", "Ваше сообщение увидит редактор, ответ появится здесь.");
  post.askedAt = new Date();
  return true;
}

export function renew(data: Data, reader: Reader, number: number): void {
  const post = mine(data, reader, number);
  if (!post || post.status !== "published" || isLive(post) || !isFree(post.rubric)) return;
  Object.assign(post, { status: "in_review", expiresAt: null, leftSeconds: 0, updatedAt: new Date() });
  moderate(data, post.id);
}

export function withdraw(data: Data, reader: Reader, number: number): void {
  const post = mine(data, reader, number);
  if (post) Object.assign(post, { status: "removed", removedBy: "reader", askedAt: null, updatedAt: new Date() });
}

/* ---------- Оплата ---------- */

/** Код ведёт на эту же показательную версию: платёжным он быть не должен. */
export function bill(data: Data, postId: string, term: string, method: Order["method"], qr: string): Order | "state" | "term" {
  const post = data.posts.find((item) => item.id === postId);
  if (!post?.readerId || !canPay(post)) return "state";
  const price = PRICES.find((item) => item.term === term);
  if (!price) return "term";
  const same = data.orders.find((order) => order.postId === postId && order.status === "waiting" && order.term === term && order.method === method && order.expiresAt.getTime() - Date.now() > 5 * 60_000);
  if (same) return same;
  const now = Date.now();
  const order: Order = {
    id: crypto.randomUUID(),
    invoice: String(Math.floor(1e9 + Math.random() * 9e9)),
    postId,
    readerId: post.readerId,
    term,
    hours: price.hours,
    amount: price.amount,
    method,
    status: "waiting",
    isTest: method === "halyk",
    qr,
    links: [],
    bankOperationId: null,
    note: null,
    confirmedBy: null,
    checkedAt: null,
    paidAt: null,
    expiresAt: new Date(now + (method === "halyk" ? QR_MINUTES * 60_000 : 86_400_000)),
    createdAt: new Date(now),
  };
  data.orders.push(order);
  return order;
}

export function settle(data: Data, id: string): void {
  const order = data.orders.find((item) => item.id === id);
  if (!order || ["paid", "refund_due", "refunded"].includes(order.status)) return;
  const post = data.posts.find((item) => item.id === order.postId);
  const placed = post && afterPayment(post, order.hours);
  if (post && placed) {
    Object.assign(post, placed.change);
    say(data, post.id, "moderator", placed.say.kk, placed.say.ru);
  }
  Object.assign(order, { status: placed ? "paid" : "refund_due", paidAt: new Date() });
}

export function decline(data: Data, id: string): boolean {
  const order = data.orders.find((item) => item.id === id && item.status === "claimed");
  if (!order) return false;
  order.status = "cancelled";
  say(data, order.postId, "moderator", "Редактор төлеміңізді таппады. Төлеген болсаңыз, чекті редакцияға жіберіңіз.", "Редактор не нашёл ваш платёж. Если вы платили, пришлите чек в редакцию.");
  return true;
}

export function refund(data: Data, id: string): boolean {
  const order = data.orders.find((item) => item.id === id && (item.status === "paid" || item.status === "refund_due"));
  if (!order) return false;
  const post = data.posts.find((item) => item.id === order.postId);
  if (post && order.status === "paid") Object.assign(post, afterRefund(post, order.hours));
  order.status = "refunded";
  say(data, order.postId, "moderator", "Ақшаңыз қайтарылды.", "Деньги возвращены.");
  return true;
}

/* ---------- Редакция ---------- */

/** Ждёт редактора: новое объявление, вопрос автора или жалоба. */
export const needsEditor = (data: Data, post: Post): boolean =>
  post.status === "in_review" || Boolean(post.askedAt) || data.reports.some((report) => report.postId === post.id && !report.resolvedAt);

export function decide(data: Data, number: number, decision: Decision, message: string, seen: number): "done" | "stale" | "gone" {
  const post = data.posts.find((item) => item.number === number);
  if (!post || (post.status === "removed" && post.removedBy === "reader")) return "gone";
  if (decision === "reply") {
    say(data, post.id, "editor", message);
    post.askedAt = null;
    return "done";
  }
  if (post.updatedAt.getTime() !== seen) return "stale";
  const now = new Date();
  const { change, say: words } = afterDecision(post, decision, message, now);
  Object.assign(post, change, { askedAt: null, updatedAt: now });
  for (const report of data.reports) if (report.postId === post.id) report.resolvedAt ??= now;
  if (message) say(data, post.id, "editor", message);
  if (words) say(data, post.id, "moderator", words.kk, words.ru);
  return "done";
}

/** Убирает всё, что связано с читателем. */
export function forget(data: Data, readerId: string): void {
  const gone = new Set(data.posts.filter((post) => post.readerId === readerId).map((post) => post.id));
  const stays = (row: { postId: string }) => !gone.has(row.postId);
  data.posts = data.posts.filter((post) => !gone.has(post.id));
  data.photos = data.photos.filter(stays);
  data.messages = data.messages.filter(stays);
  data.checks = data.checks.filter(stays);
  data.orders = data.orders.filter(stays);
  data.reports = data.reports.filter(stays);
  data.readers = data.readers.filter((reader) => reader.id !== readerId);
  if (data.me === readerId) data.me = null;
}
