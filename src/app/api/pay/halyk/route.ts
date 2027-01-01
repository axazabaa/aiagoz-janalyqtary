import { limited } from "@/server/limits";
import { onBankNotice } from "@/server/payments/orders";

export const dynamic = "force-dynamic";

const MAX_BODY = 20_000;

/**
 * Сюда Halyk ePay присылает уведомление (postLink). Содержимому не верим:
 * оно лишь подсказывает, о каком счёте спросить банк напрямую.
 */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) return Response.json({ ok: false }, { status: 413 });
  const text = (await request.text()).slice(0, MAX_BODY);
  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object") payload = parsed as Record<string, unknown>;
  } catch {
    payload = Object.fromEntries(new URLSearchParams(text));
  }
  const invoice = String(payload.invoiceId ?? payload.invoiceID ?? "");
  if (/^\d{6,15}$/.test(invoice) && !(await limited(`notice:${invoice}`, 20, 10))) {
    const { code, reason, reasonCode, amount, currency, id, reference } = payload;
    await onBankNotice(invoice, { code, reason, reasonCode, amount, currency, id, reference });
  }
  return Response.json({ ok: true });
}
