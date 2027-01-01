import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./schema";

const now = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- Оқырмандар ---------- */

export const readers = pgTable("readers", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Международный формат: +77011234567. Подтверждён кодом. */
  phone: text("phone").notNull().unique(),
  name: text("name"),
  isBlocked: boolean("is_blocked").notNull().default(false),
  /** Когда читатель согласился с правилами и обработкой данных. */
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  createdAt: now(),
});

export const readerCodes = pgTable(
  "reader_codes",
  {
    id: serial("id").primaryKey(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("reader_codes_phone_idx").on(t.phone, t.createdAt)],
);

export const readerSessions = pgTable(
  "reader_sessions",
  {
    id: text("id").primaryKey(),
    readerId: uuid("reader_id")
      .notNull()
      .references(() => readers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: now(),
  },
  (t) => [index("reader_sessions_reader_idx").on(t.readerId)],
);

/** Загруженный файл принадлежит тому, кто его загрузил: чужой путь в объявление не вставить. */
export const uploads = pgTable(
  "uploads",
  {
    path: text("path").primaryKey(),
    readerId: uuid("reader_id")
      .notNull()
      .references(() => readers.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"photo" | "video">().notNull(),
    createdAt: now(),
  },
  (t) => [index("uploads_reader_idx").on(t.readerId, t.createdAt)],
);

/* ---------- Жазбалар ---------- */

export const postStatus = pgEnum("post_status", [
  "needs_author",
  "in_review",
  "awaiting_payment",
  "published",
  "rejected",
  "removed",
]);

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Короткий номер для разговора с редакцией и подписи к платежу. */
    number: serial("number").notNull().unique(),
    readerId: uuid("reader_id").references(() => readers.id, { onDelete: "cascade" }),
    rubric: text("rubric").notNull(),
    title: text("title").notNull(),
    text: text("text").notNull(),
    /** Тенге. null вместе с priceNote = "negotiable" – цена договорная. */
    price: integer("price"),
    priceNote: text("price_note").$type<"negotiable" | "free">(),
    place: text("place"),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone"),
    sourceUrl: text("source_url"),
    video: text("video"),
    status: postStatus("status").notNull(),
    rejectReason: text("reject_reason"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** Оплаченное, но ещё не показанное время. Правка текста его не сжигает. */
    leftSeconds: integer("left_seconds").notNull().default(0),
    /** Читатель написал, когда модератор уже не отвечает: сообщение ждёт редактора. */
    askedAt: timestamp("asked_at", { withTimezone: true }),
    /** Кто снял объявление. Снятое самим автором редактор вернуть не может. */
    removedBy: text("removed_by").$type<"reader" | "editor">(),
    views: integer("views").notNull().default(0),
    phoneViews: integer("phone_views").notNull().default(0),
    /** Пример для пустой ленты, на карточке подписан «Үлгі». */
    isSample: boolean("is_sample").notNull().default(false),
    createdAt: now(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("posts_feed_idx").on(t.status, t.expiresAt),
    index("posts_reader_idx").on(t.readerId),
    index("posts_rubric_idx").on(t.rubric),
    check("posts_published_has_dates", sql`${t.status} <> 'published' or (${t.publishedAt} is not null and ${t.expiresAt} is not null)`),
    check("posts_price_positive", sql`${t.price} is null or ${t.price} >= 0`),
  ],
);

export const postPhotos = pgTable(
  "post_photos",
  {
    id: serial("id").primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    credit: text("credit"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("post_photos_post_idx").on(t.postId)],
);

/** Переписка автора с модератором и редактором. */
export const postMessages = pgTable(
  "post_messages",
  {
    id: serial("id").primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    sender: text("sender").$type<"reader" | "moderator" | "editor">().notNull(),
    textKk: text("text_kk").notNull(),
    /** Ответы модератора есть на двух языках, слова людей – как написаны. */
    textRu: text("text_ru"),
    createdAt: now(),
  },
  (t) => [index("post_messages_post_idx").on(t.postId, t.id)],
);

export type CheckItem = {
  id: string;
  level: "ok" | "tip" | "fix" | "editor";
  kk: string;
  ru: string;
};

export const postChecks = pgTable(
  "post_checks",
  {
    id: serial("id").primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    /** "rules" – обычные правила, иначе имя модели. */
    engine: text("engine").notNull(),
    verdict: text("verdict").$type<"ok" | "fix" | "editor">().notNull(),
    items: jsonb("items").$type<CheckItem[]>().notNull(),
    note: text("note"),
    tokens: jsonb("tokens").$type<{ input: number; output: number }>(),
    createdAt: now(),
  },
  (t) => [index("post_checks_post_idx").on(t.postId, t.id)],
);

export const postReports = pgTable(
  "post_reports",
  {
    id: serial("id").primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("post_reports_open_idx").on(t.resolvedAt)],
);

/* ---------- Төлем ---------- */

export const postPrices = pgTable("post_prices", {
  term: text("term").primaryKey(),
  hours: integer("hours").notNull(),
  amount: integer("amount").notNull(),
  nameKk: text("name_kk").notNull(),
  nameRu: text("name_ru").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const orderStatus = pgEnum("order_status", [
  /** QR выдан, ждём деньги. */
  "waiting",
  /** Читатель говорит, что оплатил по ссылке, редактор ещё не проверил. */
  "claimed",
  "paid",
  "expired",
  "cancelled",
  /** Деньги пришли, а размещать нечего: объявление снято или уже оплачено. */
  "refund_due",
  "refunded",
]);

export type BankLink = { name: string; url: string };

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Номер счёта для банка: только цифры, никогда не повторяется. */
    invoice: text("invoice").notNull().unique(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "restrict" }),
    readerId: uuid("reader_id")
      .notNull()
      .references(() => readers.id, { onDelete: "restrict" }),
    term: text("term").notNull(),
    hours: integer("hours").notNull(),
    amount: integer("amount").notNull(),
    method: text("method").$type<"halyk" | "kaspi">().notNull(),
    status: orderStatus("status").notNull().default("waiting"),
    /** Заказ из тестового режима: денег за ним нет. */
    isTest: boolean("is_test").notNull().default(false),
    qr: text("qr"),
    links: jsonb("links").$type<BankLink[]>().notNull().default([]),
    /** Номер операции в банке, нужен для возврата. */
    bankOperationId: text("bank_operation_id"),
    /** Что насторожило в ответе банка: другая сумма, деньги только заблокированы. Решает редактор. */
    note: text("note"),
    confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: now(),
  },
  (t) => [
    index("orders_post_idx").on(t.postId),
    index("orders_open_idx").on(t.status, t.expiresAt),
    /** Одна банковская операция оплачивает ровно один заказ. */
    uniqueIndex("orders_operation_idx").on(t.bankOperationId),
    check("orders_amount_positive", sql`${t.amount} > 0`),
  ],
);

/** Всё, что пришло от банка или сделал редактор, без правок: на случай спора. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: serial("id").primaryKey(),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    createdAt: now(),
  },
  (t) => [index("payment_events_order_idx").on(t.orderId)],
);

/* ---------- Баптау және хаттар ---------- */

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const letters = pgTable(
  "letters",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").$type<"news" | "question" | "ad">().notNull(),
    name: text("name").notNull(),
    contact: text("contact").notNull(),
    text: text("text").notNull(),
    photo: text("photo"),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => [index("letters_open_idx").on(t.doneAt)],
);

/** Счётчик просмотров статей: одна строка на статью. */
export const articleViews = pgTable("article_views", {
  slug: text("slug").primaryKey(),
  count: bigint("count", { mode: "number" }).notNull().default(0),
});

/** Посещаемость по дням. Сами посетители не хранятся, только числа. */
export const siteDays = pgTable("site_days", {
  day: date("day").primaryKey(),
  views: integer("views").notNull().default(0),
  visitors: integer("visitors").notNull().default(0),
});

/** Отпечаток посетителя на один день, чтобы не посчитать его дважды. Через два дня стирается. */
export const siteVisitors = pgTable(
  "site_visitors",
  {
    day: date("day").notNull(),
    visitor: text("visitor").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.visitor] })],
);

export type Reader = typeof readers.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostStatus = Post["status"];
export type PostPhoto = typeof postPhotos.$inferSelect;
export type PostMessage = typeof postMessages.$inferSelect;
export type PostCheck = typeof postChecks.$inferSelect;
export type PostPrice = typeof postPrices.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Letter = typeof letters.$inferSelect;
