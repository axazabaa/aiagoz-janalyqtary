import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gt, inArray, lt, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db/client";
import { loginAttempts, sessions, users } from "../db/schema";
import { clientIp } from "../request";
import { verifyPassword } from "./password";

const COOKIE = "redaksia_session";
const SESSION_DAYS = 14;
const WINDOW_MINUTES = 15;

/** Настоящий scrypt-хеш случайной строки: вход с неизвестным e-mail занимает столько же времени. */
const DUMMY_HASH =
  "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type SessionUser = { id: string; name: string; email: string; role: "admin" | "editor" | "author" };

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.id, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.isActive, true),
      ),
    )
    .limit(1);
  return row ?? null;
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/redaksia/kiru");
  return user;
}

export type SignInResult = "ok" | "invalid" | "throttled";

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const db = await getDb();
  const ip = await clientIp();
  // Лимит «почта + адрес» строгий, лимит на саму почту мягкий: чужой не сможет
  // намеренно запереть редактора, просто набирая неверный пароль.
  const limits: Record<string, number> = {
    [`pair:${email}|${ip}`]: 8,
    [`ip:${ip}`]: 30,
    [`email:${email}`]: 60,
  };
  const keys = Object.keys(limits);
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000);

  const used = await db
    .select({ key: loginAttempts.key, n: count() })
    .from(loginAttempts)
    .where(and(inArray(loginAttempts.key, keys), gt(loginAttempts.createdAt, since)))
    .groupBy(loginAttempts.key);
  if (used.some((row) => row.n >= (limits[row.key] ?? 0))) return "throttled";

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.isActive || !valid) {
    await db.insert(loginAttempts).values(keys.map((key) => ({ key })));
    return "invalid";
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ id: hashToken(token), userId: user.id, expiresAt });
  await db.delete(loginAttempts).where(eq(loginAttempts.key, `pair:${email}|${ip}`));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/redaksia",
    expires: expiresAt,
  });
  return "ok";
}

/** После смены пароля остальные устройства выходят, а это остаётся. */
export async function endOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(COOKIE)?.value;
  const db = await getDb();
  await db.delete(sessions).where(and(eq(sessions.userId, userId), token ? ne(sessions.id, hashToken(token)) : undefined));
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  jar.delete({ name: COOKIE, path: "/redaksia" });
}
