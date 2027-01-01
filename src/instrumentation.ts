type Timers = { __reconcile?: NodeJS.Timeout; __tidy?: NodeJS.Timeout };

/** Запускает работу по расписанию. Пока прошлый запуск не кончился, новый не начинается. */
function every(ms: number, name: string, job: () => Promise<void>): NodeJS.Timeout {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await job();
    } catch (error) {
      console.error(`${name}:`, error instanceof Error ? error.message : error);
    } finally {
      busy = false;
    }
  }, ms);
  timer.unref();
  return timer;
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const state = globalThis as unknown as Timers;
  clearInterval(state.__reconcile);
  clearInterval(state.__tidy);

  // Раз в минуту спрашиваем банк об открытых счетах: вдруг читатель оплатил и закрыл страницу.
  const { reconcileOrders } = await import("./server/payments/orders");
  state.__reconcile = every(60_000, "Сверка платежей", reconcileOrders);

  // Раз в час убираем то, что больше не нужно: старые коды, попытки входа, брошенные файлы.
  const { tidyUp } = await import("./server/tidy");
  state.__tidy = every(3_600_000, "Уборка", tidyUp);
}
