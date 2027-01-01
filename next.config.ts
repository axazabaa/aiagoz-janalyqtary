import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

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
  turbopack: { root: import.meta.dirname },
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "sharp"],
  poweredByHeader: false,
  agentRules: false,
  experimental: { serverActions: { bodySizeLimit: "9mb" }, agentUpgrade: false },
  // Имя файла уникально и содержимое под ним не меняется, поэтому уменьшенные копии храним месяц.
  images: { localPatterns: [{ pathname: "/media/**" }, { pathname: "/brand/**" }], minimumCacheTTL: 2_592_000 },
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
