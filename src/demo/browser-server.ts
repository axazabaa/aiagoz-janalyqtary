import { BASE } from "@/lib/demo";
import { notify } from "./go";
import { toDataUrl } from "./photo";

/**
 * Отвечает на запросы, которые на настоящем сайте уходят на сервер. Здесь сервера нет,
 * поэтому наружу не отправляется ничего: ни снимки, ни счётчики просмотров.
 */
export function installBrowserServer(): void {
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (url.origin !== window.location.origin) return real(input, init);
    const path = url.pathname.startsWith(`${BASE}/`) ? url.pathname.slice(BASE.length) : url.pathname;
    const headers = new Headers(init?.headers);

    if (path === "/api/upload" && init?.body instanceof FormData) {
      const file = init.body.get("file");
      return file instanceof File ? Response.json({ path: await toDataUrl(file) }) : new Response(null, { status: 400 });
    }
    if (path.startsWith("/api/")) return new Response(null, { status: 204 });
    if (headers.has("next-action")) {
      notify();
      throw new Error("Көрсету нұсқасы");
    }
    // Переходы без перезагрузки просят у сервера данные страницы. Их нет, браузер откроет страницу обычным способом.
    if (headers.has("rsc") || url.searchParams.has("_rsc")) return new Response(null, { status: 404 });
    return real(input, init);
  };
}
