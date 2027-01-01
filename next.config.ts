import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Показательная версия: готовые страницы для GitHub Pages, сервера у них нет. Собирает её npm run demo.
 * Действия читателя и редактора подменяются на такие же, но в браузере (папка src/demo).
 */
const isDemo = process.env.NEXT_PUBLIC_DEMO === "1";
const demoAlias = {
  "@/components/Link": "./src/demo/Link.tsx",
  "@/app/(site)/[locale]/actions": "./src/demo/site-actions.ts",
  "@/app/(desk)/redaksia/post-actions": "./src/demo/desk-actions.ts",
};
/** В обычной сборке всё наоборот: вместо показательных частей стоят пустышки. */
const siteAlias = Object.fromEntries(["Bar", "Cabinet", "City", "Desk", "Feed", "Search", "search-index", "text", "wait"].map((name) => [`@/demo/${name}`, "./src/demo/off.ts"]));

const csp = [
  "default-src 'self'",
  // Next.js вставляет небольшие встроенные скрипты для гидратации.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  env: { NEXT_PUBLIC_DEMO: isDemo ? "1" : "", NEXT_PUBLIC_BASE: isDemo ? (process.env.NEXT_PUBLIC_BASE ?? "") : "" },
  ...(isDemo ? { basePath: process.env.NEXT_PUBLIC_BASE } : {}),
  turbopack: { root: import.meta.dirname, resolveAlias: isDemo ? demoAlias : siteAlias },
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "sharp"],
  poweredByHeader: false,
  agentRules: false,
  experimental: { serverActions: { bodySizeLimit: "9mb" }, agentUpgrade: false },
  // Имя файла уникально и содержимое под ним не меняется, поэтому уменьшенные копии храним месяц.
  images: isDemo
    ? { loader: "custom", loaderFile: "./src/demo/image-loader.ts", deviceSizes: [768, 1280], imageSizes: [256, 384] }
    : { localPatterns: [{ pathname: "/media/**" }, { pathname: "/brand/**" }], minimumCacheTTL: 2_592_000 },
  async redirects() {
    return [{ source: "/", destination: "/kk", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Браузер учитывает это только по HTTPS. На своём компьютере заголовок ни к чему.
          ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
        ],
      },
    ];
  },
};

export default config;
