import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Locale } from "@/lib/time";
import type { Reader } from "../db/schema-posts";
import { endSession, readerByToken, SESSION_DAYS } from "./account";

const COOKIE = "oqyrman_session";

export const getReader = cache(async (): Promise<Reader | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? readerByToken(token) : null;
});

export async function requireReader(locale: Locale, next: string): Promise<Reader> {
  const reader = await getReader();
  if (!reader) redirect(`/${locale}/kabinet/kiru?next=${encodeURIComponent(next)}`);
  return reader;
}

export async function startSession(token: string): Promise<void> {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function closeSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(token);
  jar.delete(COOKIE);
}

export const clientIp = async (): Promise<string> =>
  (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

/** Возврат после входа – только на страницы этого же сайта. */
export const safeNext = (value: unknown, fallback: string): string =>
  typeof value === "string" && /^\/(kk|ru)(\/[\w./-]*)?(\?[\w=&%-]*)?$/.test(value) ? value : fallback;
