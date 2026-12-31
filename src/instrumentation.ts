/** Раз в минуту проверяет в банке открытые счета: вдруг читатель оплатил и закрыл страницу. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reconcileOrders } = await import("./server/payments/orders");
  const state = globalThis as unknown as { __reconcile?: NodeJS.Timeout };
  clearInterval(state.__reconcile);
  let busy = false;
  state.__reconcile = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await reconcileOrders();
    } catch (error) {
      console.error("Сверка платежей:", error instanceof Error ? error.message : error);
    } finally {
      busy = false;
    }
  }, 60_000);
  state.__reconcile.unref();
}
