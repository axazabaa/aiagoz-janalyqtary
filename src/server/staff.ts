import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import { hashPassword, verifyPassword } from "./auth/password";
import { type Actor, assertCan, canManageStaff } from "./auth/permissions";
import { getDb } from "./db/client";
import { auditLog, type Role, sessions, users } from "./db/schema";
import type { StaffInput } from "./validation";

export type Staff = { id: string; name: string; email: string; role: Role; isActive: boolean; createdAt: Date };

/** last – последний администратор, self – сам себя, taken – почта занята. */
export class StaffError extends Error {
  constructor(readonly reason: "last" | "self" | "taken" | "password") {
    super(reason);
  }
}

const newPassword = () => randomBytes(9).toString("base64url");
const view = { id: users.id, name: users.name, email: users.email, role: users.role, isActive: users.isActive, createdAt: users.createdAt };

export async function listStaff(actor: Actor): Promise<Staff[]> {
  assertCan(canManageStaff(actor));
  const db = await getDb();
  return db.select(view).from(users).orderBy(desc(users.isActive), asc(users.name));
}

/** Пароль придумывает сайт и показывает один раз. В журнал он не попадает. */
export async function addStaff(actor: Actor, input: StaffInput): Promise<{ email: string; password: string }> {
  assertCan(canManageStaff(actor));
  const password = newPassword();
  const passwordHash = await hashPassword(password);
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [created] = await tx.insert(users).values({ ...input, passwordHash }).onConflictDoNothing().returning({ id: users.id });
    if (!created) throw new StaffError("taken");
    await tx.insert(auditLog).values({ userId: actor.id, action: "create", entity: "user", entityId: created.id, meta: { title: input.name, role: input.role } });
  });
  return { email: input.email, password };
}

/** Роль и доступ. Нельзя закрыть вход себе и оставить редакцию без администратора. */
export async function changeStaff(actor: Actor, id: string, change: { role?: Role; isActive?: boolean }): Promise<void> {
  assertCan(canManageStaff(actor));
  if (id === actor.id) throw new StaffError("self");
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, id)).for("update").limit(1);
    assertCan(Boolean(user));
    const next = { role: change.role ?? user!.role, isActive: change.isActive ?? user!.isActive };
    if (user!.role === "admin" && user!.isActive && (next.role !== "admin" || !next.isActive)) {
      const [others] = await tx.select({ n: count() }).from(users).where(and(eq(users.role, "admin"), eq(users.isActive, true), ne(users.id, id)));
      if (!others?.n) throw new StaffError("last");
    }
    await tx.update(users).set(next).where(eq(users.id, id));
    if (!next.isActive) await tx.delete(sessions).where(eq(sessions.userId, id));
    await tx.insert(auditLog).values({ userId: actor.id, action: "update", entity: "user", entityId: id, meta: { title: user!.name, ...next } });
  });
}

/** Сотрудник забыл пароль: выдаём новый, прежние входы закрываем. */
export async function resetPassword(actor: Actor, id: string): Promise<{ email: string; password: string }> {
  assertCan(canManageStaff(actor));
  const password = newPassword();
  const passwordHash = await hashPassword(password);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [user] = await tx.update(users).set({ passwordHash }).where(eq(users.id, id)).returning({ email: users.email, name: users.name });
    assertCan(Boolean(user));
    await tx.delete(sessions).where(eq(sessions.userId, id));
    await tx.insert(auditLog).values({ userId: actor.id, action: "password", entity: "user", entityId: id, meta: { title: user!.name } });
    return { email: user!.email, password };
  });
}

export async function changeOwnPassword(actor: Actor, current: string, next: string): Promise<void> {
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, actor.id)).limit(1);
  if (!user || !(await verifyPassword(current, user.passwordHash))) throw new StaffError("password");
  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, actor.id));
  await db.insert(auditLog).values({ userId: actor.id, action: "password", entity: "user", entityId: actor.id, meta: { title: user.name } });
}

/** Журнал действий: кто и что менял в панели. */
export const JOURNAL_PAGE = 100;
export async function listJournal(actor: Actor, page = 1) {
  assertCan(canManageStaff(actor));
  const db = await getDb();
  return db
    .select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, meta: auditLog.meta, createdAt: auditLog.createdAt, who: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .orderBy(desc(auditLog.id))
    .limit(JOURNAL_PAGE + 1)
    .offset((page - 1) * JOURNAL_PAGE);
}
