import { lt } from "drizzle-orm";
import { getDb } from "./db/client";
import { sessions } from "./db/schema";
import { forgetOldAttempts } from "./limits";
import { cleanUploads } from "./posts/posts";
import { forgetOldLogins } from "./reader/account";
import { forgetVisitors } from "./stats";

/** Ежечасная уборка. Шаги не зависят друг от друга: сбой одного не мешает остальным. */
export async function tidyUp(): Promise<void> {
  const steps: [string, () => Promise<unknown>][] = [
    ["попытки входа", forgetOldAttempts],
    ["коды и сессии читателей", forgetOldLogins],
    ["сессии редакции", async () => (await getDb()).delete(sessions).where(lt(sessions.expiresAt, new Date()))],
    ["отпечатки посетителей", () => forgetVisitors()],
    ["брошенные файлы", cleanUploads],
  ];
  for (const [name, step] of steps) {
    try {
      await step();
    } catch (error) {
      console.error(`Уборка, ${name}:`, error instanceof Error ? error.message : error);
    }
  }
}
