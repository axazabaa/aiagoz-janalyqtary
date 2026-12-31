import { limited } from "@/server/limits";
import { onBankNotice } from "@/server/payments/orders";

export const dynamic = "force-dynamic";

/**
 * Сюда Halyk ePay присылает уведомление (postLink). Содержимому не верим:
 * оно лишь подсказывает, о каком счёте спросить банк напрямую.
 */
export async function POST(request: Request) {
  const text = (await request.text()).slice(0, 20_000);
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(text) as Record<string, unknown>;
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
