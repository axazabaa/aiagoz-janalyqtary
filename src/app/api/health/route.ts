import { sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

/** Жив ли сайт и отвечает ли база. Для программы, которая следит за сервером. */
export async function GET() {
  try {
    await (await getDb()).execute(sql`select 1`);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("База не отвечает:", error instanceof Error ? error.message : error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
