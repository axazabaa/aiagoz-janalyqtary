import type { BankLink, Order } from "../db/schema-posts";

/**
 * Halyk ePay, оплата по QR. Документация: https://epayment.kz/docs/qr-by-api
 *
 * Этот QR межбанковский: в ответе банк перечисляет приложения, которые его принимают,
 * и среди них есть Kaspi. Поэтому отдельное подключение Kaspi не обязательно.
 */
const HOSTS = {
  test: { oauth: "https://test-epay-oauth.epayment.kz/oauth2/token", api: "https://test-epay-api.epayment.kz" },
  live: { oauth: "https://epay-oauth.homebank.kz/oauth2/token", api: "https://epay-api.homebank.kz" },
};
/** Банк закрывает неоплаченный QR через 20 минут. */
export const QR_MINUTES = 20;
const TIMEOUT = 20_000;

type Config = { mode: "test" | "live"; clientId: string; clientSecret: string; terminal: string };

export function halykConfig(): Config | null {
  const { HALYK_CLIENT_ID: clientId, HALYK_CLIENT_SECRET: clientSecret, HALYK_TERMINAL_ID: terminal, HALYK_MODE } = process.env;
  if (!clientId || !clientSecret || !terminal) return null;
  const mode = HALYK_MODE === "live" ? "live" : "test";
  // На рабочем сервере тестовый режим раздавал бы платные места бесплатно.
  if (mode === "test" && process.env.NODE_ENV === "production" && process.env.ALLOW_TEST_MODE !== "1") return null;
  return { mode, clientId, clientSecret, terminal };
}

export const halykTestMode = () => halykConfig()?.mode === "test";

export class BankError extends Error {}

async function call(url: string, init: RequestInit): Promise<{ status: number; data: Record<string, unknown> }> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  } catch (error) {
    throw new BankError(`банк не отвечает: ${error instanceof Error ? error.message : "сеть"}`);
  }
  const text = await response.text();
  try {
    return { status: response.status, data: text ? (JSON.parse(text) as Record<string, unknown>) : {} };
  } catch {
    throw new BankError(`банк ответил не по протоколу, код ${response.status}`);
  }
}

async function getToken(config: Config, order: Pick<Order, "invoice" | "amount">): Promise<string> {
  const body = new FormData();
  body.append("grant_type", "client_credentials");
  body.append("scope", "webapi usermanagement email_send verification statement statistics payment");
  body.append("client_id", config.clientId);
  body.append("client_secret", config.clientSecret);
  body.append("terminal", config.terminal);
  body.append("invoiceID", order.invoice);
  body.append("amount", String(order.amount));
  body.append("currency", "KZT");
  const { status, data } = await call(HOSTS[config.mode].oauth, { method: "POST", body });
  if (status !== 200 || typeof data.access_token !== "string") throw new BankError(`банк не выдал доступ, код ${status}`);
  return data.access_token;
}

export type QrResult = { qr: string; links: BankLink[]; expiresAt: Date };

export async function createHalykQr(order: Pick<Order, "invoice" | "amount">, description: string, postLink: string): Promise<QrResult> {
  const config = halykConfig();
  if (!config) throw new BankError("Halyk ePay не подключён");
  const token = await getToken(config, order);
  const { status, data } = await call(`${HOSTS[config.mode].api}/payment/qr/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ accountId: order.invoice, postLink, failurePostLink: postLink, description, language: "kk" }),
  });
  if (status !== 200 || typeof data.qrcode !== "string") throw new BankError(`банк не создал QR, код ${data.code ?? status}`);

  const links: BankLink[] = [];
  const isWeb = (value: unknown): value is string => typeof value === "string" && value.startsWith("https://");
  if (isWeb(data.homebankLink)) links.push({ name: "Halyk", url: data.homebankLink });
  const banks = (data.npckBanksResponse as { banks?: Record<string, unknown>[] } | undefined)?.banks ?? [];
  for (const bank of banks) {
    // В тестовой среде среди банков есть учебные, читателю они не нужны.
    if (bank.status === "ACTIVE" && bank.acceptsQrV2 === true && isWeb(bank.deeplinkUrl) && !/mock|test/i.test(String(bank.name))) {
      links.push({ name: String(bank.name).replace(/^АО\s*/i, "").replace(/["«»]/g, "").trim(), url: bank.deeplinkUrl });
    }
  }
  return { qr: data.qrcode, links, expiresAt: new Date(Date.now() + QR_MINUTES * 60_000) };
}

export type BankAnswer = {
  /** unclear – деньги в банке есть, но сами мы их принять не можем: решает редактор. */
  state: "waiting" | "paid" | "failed" | "unclear";
  operationId?: string;
  note?: string;
  raw: Record<string, unknown>;
};

/** Спрашивает банк сам. Уведомлению на слово не верим, деньги подтверждает только этот ответ. */
export async function checkHalyk(order: Pick<Order, "invoice" | "amount">): Promise<BankAnswer> {
  const config = halykConfig();
  if (!config) throw new BankError("Halyk ePay не подключён");
  const token = await getToken(config, order);
  const { data } = await call(`${HOSTS[config.mode].api}/check-status/payment/transaction/${order.invoice}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return readAnswer(data, order, config.terminal);
}

export function readAnswer(data: Record<string, unknown>, order: Pick<Order, "invoice" | "amount">, terminal: string): BankAnswer {
  const code = String(data.resultCode ?? "");
  const operation = (data.transaction ?? {}) as Record<string, unknown>;
  const raw = {
    resultCode: code,
    statusName: operation.statusName ?? null,
    amount: operation.amount ?? null,
    currency: operation.currency ?? null,
    invoiceID: operation.invoiceID ?? null,
    id: operation.id ?? null,
    reference: operation.reference ?? null,
  };
  if (code === "101") return { state: "failed", raw };
  if (code !== "100") return { state: "waiting", raw };

  const matches =
    String(operation.invoiceID) === order.invoice &&
    Number(operation.amount) === order.amount &&
    operation.currency === "KZT" &&
    (!operation.terminalID || operation.terminalID === terminal);
  const status = String(operation.statusName).toUpperCase();
  const operationId = typeof operation.id === "string" && operation.id ? operation.id : undefined;
  if (status === "CHARGE" && matches && operationId) return { state: "paid", operationId, raw };
  if (status === "CHARGE") {
    return { state: "unclear", operationId, note: `Банк төлемді көріп тұр, бірақ сомасы не нөмірі сәйкес емес: ${operation.amount ?? "?"} ${operation.currency ?? ""}`.trim(), raw };
  }
  // AUTH: деньги у покупателя заблокированы, но газете ещё не переведены.
  if (status === "AUTH") return { state: "unclear", operationId, note: "Ақша банкте бұғатталған, бірақ газетке әлі аударылмаған.", raw };
  return { state: "waiting", raw: { ...raw, matches } };
}

export async function refundHalyk(order: Pick<Order, "invoice" | "amount" | "bankOperationId">): Promise<void> {
  const config = halykConfig();
  if (!config || !order.bankOperationId) throw new BankError("нет данных для возврата");
  const token = await getToken(config, order);
  const { status, data } = await call(`${HOSTS[config.mode].api}/operation/${order.bankOperationId}/refund`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (status !== 200) throw new BankError(`банк не вернул деньги, код ${data.code ?? status}`);
}
