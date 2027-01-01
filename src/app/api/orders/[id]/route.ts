import { isUuid } from "@/lib/ids";
import { getMyOrder, refreshOrder } from "@/server/payments/orders";
import { getReader } from "@/server/reader/session";

export const dynamic = "force-dynamic";

/** Страница оплаты спрашивает отсюда, пришли ли деньги. Чужой заказ не виден. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reader = await getReader();
  const order = reader && isUuid(id) ? await getMyOrder(reader, id) : null;
  if (!order) return Response.json({ error: "not_found" }, { status: 404 });
  const fresh = await refreshOrder(order);
  return Response.json({ status: fresh.status }, { headers: { "Cache-Control": "no-store" } });
}
