import { and, desc, eq, gte, lte } from "drizzle-orm";
import { localNow } from "@/lib/time";
import { type Actor, assertCan, canManageAds } from "./auth/permissions";
import { getDb } from "./db/client";
import { type Ad, ads, auditLog } from "./db/schema";
import type { AdInput } from "./validation";

/** Если на место претендуют несколько объявлений, они чередуются по часам. */
export async function pickAd(slot: Ad["slot"], now = new Date()): Promise<Ad | null> {
  const { date } = localNow(now);
  const db = await getDb();
  const running = await db
    .select()
    .from(ads)
    .where(
      and(eq(ads.slot, slot), eq(ads.isActive, true), lte(ads.startsOn, date), gte(ads.endsOn, date)),
    )
    .orderBy(ads.id);
  if (running.length === 0) return null;
  return running[Math.floor(now.getTime() / 3_600_000) % running.length] ?? null;
}

export async function listAdsForDesk(actor: Actor): Promise<Ad[]> {
  assertCan(canManageAds(actor));
  const db = await getDb();
  return db.select().from(ads).orderBy(desc(ads.endsOn), desc(ads.id));
}

export async function saveAd(actor: Actor, id: number | null, input: AdInput): Promise<void> {
  assertCan(canManageAds(actor));
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [saved] = id
      ? await tx.update(ads).set(input).where(eq(ads.id, id)).returning({ id: ads.id })
      : await tx.insert(ads).values(input).returning({ id: ads.id });
    assertCan(Boolean(saved));
    await tx.insert(auditLog).values({
      userId: actor.id,
      action: id ? "update" : "create",
      entity: "ad",
      entityId: String(saved?.id),
      meta: { advertiser: input.advertiser, slot: input.slot },
    });
  });
}
