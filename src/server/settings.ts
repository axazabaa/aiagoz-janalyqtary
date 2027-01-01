import { eq } from "drizzle-orm";
import { z } from "zod";
import { type Actor, assertCan, isEditor } from "./auth/permissions";
import { getDb } from "./db/client";
import { auditLog } from "./db/schema";
import { postPrices, settings } from "./db/schema-posts";

const deskSettings = z.object({
  /** Чистое объявление сразу идёт к оплате, без редактора. */
  autoApprove: z.boolean().default(false),
  /** Постоянная ссылка на оплату из приложения Kaspi Pay. */
  kaspiLink: z.string().nullable().default(null),
});
export type DeskSettings = z.output<typeof deskSettings>;

const KEY = "desk";

export async function getSettings(): Promise<DeskSettings> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return deskSettings.parse(row?.value ?? {});
}

/** Ссылка принимается только с адресов Kaspi: чужой адрес увёл бы деньги читателей. */
export const kaspiLinkInput = z
  .string()
  .trim()
  .refine((value) => value === "" || /^https:\/\/([a-z0-9-]+\.)*kaspi\.kz\/\S+$/i.test(value), "Сілтеме https://pay.kaspi.kz/... түрінде болуы керек.")
  .transform((value) => value || null);

export async function saveSettings(actor: Actor, value: DeskSettings, amounts: Record<string, number>): Promise<void> {
  assertCan(isEditor(actor));
  if (Object.values(amounts).some((amount) => !Number.isInteger(amount) || amount <= 0)) throw new Error("Цена должна быть целым числом больше нуля.");
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(settings)
      .values({ key: KEY, value, updatedBy: actor.id })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedBy: actor.id, updatedAt: new Date() } });
    for (const [term, amount] of Object.entries(amounts)) {
      await tx.update(postPrices).set({ amount }).where(eq(postPrices.term, term));
    }
    await tx.insert(auditLog).values({
      userId: actor.id,
      action: "update",
      entity: "settings",
      entityId: KEY,
      meta: { ...value, amounts },
    });
  });
}

export async function listPrices() {
  const db = await getDb();
  return db.select().from(postPrices).orderBy(postPrices.sort);
}
