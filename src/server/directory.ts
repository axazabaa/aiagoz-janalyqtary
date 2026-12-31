import { and, asc, eq } from "drizzle-orm";
import { type Actor, assertCan, canManageDirectory } from "./auth/permissions";
import { getDb } from "./db/client";
import { auditLog, historyEvents, type OpeningHours, type Place, places, services } from "./db/schema";
import type { PlaceInput } from "./validation";

export async function listPlaces(kind?: Place["kind"]): Promise<Place[]> {
  const db = await getDb();
  return db
    .select()
    .from(places)
    .where(and(eq(places.isActive, true), kind ? eq(places.kind, kind) : undefined))
    .orderBy(asc(places.sort), asc(places.id));
}

export async function listHistory() {
  const db = await getDb();
  return db.select().from(historyEvents).orderBy(asc(historyEvents.year));
}

export async function listServices() {
  const db = await getDb();
  return db.select().from(services).orderBy(asc(services.sort));
}

/* ---------- Редакция ---------- */

export async function listPlacesForDesk(actor: Actor): Promise<Place[]> {
  assertCan(canManageDirectory(actor));
  const db = await getDb();
  return db.select().from(places).orderBy(asc(places.kind), asc(places.sort), asc(places.id));
}

export function hoursFromForm(input: Pick<PlaceInput, "always" | "opens" | "closes">, previous: OpeningHours | null): OpeningHours | null {
  if (input.always) return { always: true };
  if (!input.opens || !input.closes) return null;
  // Особые часы отдельных дней (например, выходных) форма не показывает, но и не стирает.
  const { always: _always, ...days } = previous ?? {};
  return { ...days, "*": [input.opens, input.closes] };
}

export async function savePlace(actor: Actor, id: number | null, input: PlaceInput): Promise<void> {
  assertCan(canManageDirectory(actor));
  const { opens, closes, always, ...fields } = input;
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [current] = id ? await tx.select().from(places).where(eq(places.id, id)).limit(1) : [];
    if (id) assertCan(Boolean(current));
    const values = { ...fields, hours: hoursFromForm({ opens, closes, always }, current?.hours ?? null) };
    const [saved] = id
      ? await tx.update(places).set(values).where(eq(places.id, id)).returning({ id: places.id })
      : await tx.insert(places).values({ ...values, sort: 100 }).returning({ id: places.id });
    await tx.insert(auditLog).values({
      userId: actor.id,
      action: id ? "update" : "create",
      entity: "place",
      entityId: String(saved?.id),
      meta: { name: input.name },
    });
  });
}
