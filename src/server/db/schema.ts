import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/* ---------- Редакция және қауіпсіздік ---------- */

export const userRole = pgEnum("user_role", ["admin", "editor", "author"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: userRole("role").notNull().default("author"),
  passwordHash: text("password_hash").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** id – SHA-256 от токена: утечка таблицы не даёт войти в чужую сессию. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    key: text("key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_key_idx").on(t.key, t.createdAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId)],
);

/* ---------- Газет ---------- */

export const rubrics = pgTable("rubrics", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  nameKk: text("name_kk").notNull(),
  nameRu: text("name_ru").notNull(),
  /** Название рубрики так, как оно напечатано в газете (латиница). */
  masthead: text("masthead").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const issues = pgTable("issues", {
  id: serial("id").primaryKey(),
  /** Номер в году: № 53. */
  number: integer("number").notNull(),
  /** Сквозной номер с основания газеты: 11050. */
  totalNumber: integer("total_number").notNull().unique(),
  publishedOn: date("published_on").notNull(),
  cover: text("cover"),
});

export const articleStatus = pgEnum("article_status", ["draft", "published", "archived"]);

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    rubricId: integer("rubric_id")
      .notNull()
      .references(() => rubrics.id),
    issueId: integer("issue_id").references(() => issues.id, { onDelete: "set null" }),
    status: articleStatus("status").notNull().default("draft"),
    titleKk: text("title_kk").notNull(),
    titleRu: text("title_ru"),
    leadKk: text("lead_kk").notNull().default(""),
    leadRu: text("lead_ru"),
    bodyKk: text("body_kk").notNull().default(""),
    bodyRu: text("body_ru"),
    author: text("author"),
    source: text("source"),
    sourceUrl: text("source_url"),
    cover: text("cover"),
    captionKk: text("caption_kk"),
    captionRu: text("caption_ru"),
    /** CSS object-position: какая часть снимка важна при обрезке. */
    coverFocus: text("cover_focus").notNull().default("50% 35%"),
    /** Главная тема номера, одна на весь сайт. */
    isLead: boolean("is_lead").notNull().default(false),
    /** Стоит первой в своей рубрике, даже если вышли более свежие статьи. */
    isPinned: boolean("is_pinned").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("articles_feed_idx").on(t.status, t.publishedAt),
    index("articles_rubric_idx").on(t.rubricId),
    index("articles_issue_idx").on(t.issueId),
    check(
      "articles_published_has_date",
      sql`${t.status} <> 'published' or ${t.publishedAt} is not null`,
    ),
  ],
);

/* ---------- Анықтамалық ---------- */

export const placeKind = pgEnum("place_kind", ["food", "mosque"]);

/** Ключ – день недели (0 – воскресенье), "*" – все остальные дни. */
export type OpeningHours = { always?: true } & Partial<Record<string, [string, string] | true>>;

export const places = pgTable("places", {
  id: serial("id").primaryKey(),
  kind: placeKind("kind").notNull(),
  name: text("name").notNull(),
  typeKk: text("type_kk"),
  typeRu: text("type_ru"),
  addressKk: text("address_kk").notNull(),
  addressRu: text("address_ru").notNull(),
  phone: text("phone"),
  hours: jsonb("hours").$type<OpeningHours>(),
  lat: real("lat"),
  lng: real("lng"),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/* ---------- Тарих ---------- */

export const historyEvents = pgTable("history_events", {
  id: serial("id").primaryKey(),
  year: integer("year").notNull(),
  name: text("name").notNull(),
  textKk: text("text_kk").notNull(),
  textRu: text("text_ru").notNull(),
});

/* ---------- Жарнама ---------- */

export const adSlot = pgEnum("ad_slot", ["home_wide", "home_side", "article"]);

export const ads = pgTable(
  "ads",
  {
    id: serial("id").primaryKey(),
    slot: adSlot("slot").notNull(),
    advertiser: text("advertiser").notNull(),
    titleKk: text("title_kk").notNull(),
    titleRu: text("title_ru"),
    textKk: text("text_kk"),
    textRu: text("text_ru"),
    image: text("image"),
    url: text("url"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ads_slot_idx").on(t.slot, t.startsOn, t.endsOn),
    check("ads_period_valid", sql`${t.endsOn} >= ${t.startsOn}`),
  ],
);

/* ---------- Қызметтер витринасы ---------- */

export const serviceStatus = pgEnum("service_status", ["active", "soon"]);

export const services = pgTable("services", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  status: serviceStatus("status").notNull(),
  nameKk: text("name_kk").notNull(),
  nameRu: text("name_ru").notNull(),
  textKk: text("text_kk").notNull(),
  textRu: text("text_ru").notNull(),
  /** Внутренняя ссылка для работающих услуг, без языка: "/anyqtamalyq". */
  href: text("href"),
  sort: integer("sort").notNull().default(0),
});

export type User = typeof users.$inferSelect;
export type Role = User["role"];
export type Rubric = typeof rubrics.$inferSelect;
export type Issue = typeof issues.$inferSelect;
export type Article = typeof articles.$inferSelect;
export type Place = typeof places.$inferSelect;
export type Ad = typeof ads.$inferSelect;
export type Service = typeof services.$inferSelect;
export type HistoryEvent = typeof historyEvents.$inferSelect;
