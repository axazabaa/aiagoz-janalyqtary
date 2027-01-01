import type { Article, Role } from "../db/schema";

/**
 * Все права редакции в одном месте.
 *  author – пишет свои материалы, пока они не опубликованы;
 *  editor – правит и публикует всё, ведёт справочник и рекламу;
 *  admin  – то же, что editor, и ещё сотрудники с журналом действий.
 */
export type Actor = { id: string; role: Role };
type Ownership = Pick<Article, "createdBy" | "status">;

export const isEditor = (actor: Actor) => actor.role === "admin" || actor.role === "editor";

export const canPublish = isEditor;
export const canManageDirectory = isEditor;
export const canManageAds = isEditor;
export const canManageStaff = (actor: Actor) => actor.role === "admin";

export function canEditArticle(actor: Actor, article: Ownership): boolean {
  if (isEditor(actor)) return true;
  return article.createdBy === actor.id && article.status === "draft";
}

export class ForbiddenError extends Error {
  constructor(message = "Бұл әрекетке рұқсатыңыз жоқ.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function assertCan(allowed: boolean): asserts allowed {
  if (!allowed) throw new ForbiddenError();
}
