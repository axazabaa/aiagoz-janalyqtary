import "server-only";
import { headers } from "next/headers";

/**
 * Адрес посетителя, по нему считаются попытки входа и отправки.
 * Прокси дописывает настоящий адрес в конец X-Forwarded-For, а начало списка
 * может прислать сам посетитель. Поэтому считаем с конца.
 * PROXY_COUNT – сколько своих прокси стоит перед сайтом, обычно один.
 */
export async function clientIp(): Promise<string> {
  const list = (await headers()).get("x-forwarded-for")?.split(",").map((item) => item.trim()).filter(Boolean) ?? [];
  const hops = Math.max(1, Number(process.env.PROXY_COUNT) || 1);
  const ip = list[Math.max(0, list.length - hops)];
  if (!ip) return "local";
  // Одному абоненту IPv6 достаётся целая сеть, поэтому берём её начало.
  return ip.includes(":") && !ip.includes(".") ? ip.split(":").slice(0, 4).join(":") : ip;
}