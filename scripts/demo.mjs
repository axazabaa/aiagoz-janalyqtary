import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import sharp from "sharp";

/*
 * Показательная версия для GitHub Pages: готовые страницы без сервера и базы.
 *   npm run demo                собрать страницы в .tmp/demo/site и проверить ссылки
 *   npm run demo -- --skip-build   то же, но взять прошлую сборку Next.js
 *   npm run demo -- --serve        открыть готовое у себя, адреса работают как на GitHub
 *   npm run demo -- --push         выложить готовое в ветку gh-pages
 */

const root = path.resolve(import.meta.dirname, "..");
const work = path.join(root, ".tmp", "demo");
const out = path.join(work, "site");
const flags = new Set(process.argv.slice(2));
const git = (args, cwd = root) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

const remote = git(["remote", "get-url", "origin"]);
const [, owner, repo] = remote.match(/github\.com[/:]([^/]+)\/(.+?)(?:\.git)?$/) ?? [];
if (!owner) throw new Error("У проекта нет репозитория на GitHub: git remote get-url origin.");
const base = `/${repo}`;
const site = `https://${owner.toLowerCase()}.github.io${base}`;
const PORT = 3042;
const WIDTHS = [256, 384, 768, 1280];

const env = {
  ...process.env,
  NEXT_PUBLIC_DEMO: "1",
  NEXT_PUBLIC_BASE: base,
  NEXT_TELEMETRY_DISABLED: "1",
  SITE_URL: site,
  // Своя временная база: рабочие данные показ не трогает и наружу не выносит.
  DATABASE_URL: "",
  PGLITE_DIR: path.join(work, "pg"),
  STORAGE_DIR: path.join(work, "storage"),
  ALLOW_EMBEDDED_DB: "1",
  ADMIN_EMAIL: "redaksia@example.com",
  ADMIN_PASSWORD: "",
};
const node = (args) => execFileSync(process.execPath, args, { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] });
const tsx = (...args) => node([path.join("node_modules", "tsx", "dist", "cli.mjs"), ...args]);

/* ---------- Адреса ---------- */

/** Страницы, которые сами разбирают параметры в браузере: им нужен один файл на все случаи. */
const LIVE = /^\/(?:(?:kk|ru)\/(?:jazbalar|jazba-beru|kabinet|izdeu|anyqtamalyq|hat)|redaksia\/(?:jazbalar|tolemder|hattar))$/;
/** Страницы, у которых параметры превращены в путь. Обратное правило – в src/demo/address.ts. */
const QUERY = /^(\/(?:(?:kk|ru)\/janalyq(?:\/[a-z-]+)?|redaksia(?:\/(?:anyqtamalyq|jarnama|nomirler|komek|jurnal|maqala\/[^/]+\/korinis))?))\/((?:bet|kui|til|nomir|oryn|jarnama)-[^/]+)$/;

const serverAddress = (page) => {
  const [, parent, tail] = page.match(QUERY) ?? [];
  if (!parent) return page;
  const query = new URLSearchParams(tail.split("_").map((part) => [part.slice(0, part.indexOf("-")), part.slice(part.indexOf("-") + 1)]));
  return `${parent}?${query}`;
};

/** Как ищет файл GitHub Pages: сам адрес, затем .html, затем папка с index.html. */
function resolveFile(address) {
  const clean = decodeURIComponent(address).replace(/^\/+/, "");
  const file = path.join(out, clean);
  if (!file.startsWith(out)) return null;
  for (const candidate of [file, `${file}.html`, path.join(file, "index.html")]) if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
}

const put = (address, data) => {
  const file = path.join(out, address);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
};

/* ---------- Сборка ---------- */

async function startServer() {
  const server = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "start", "--port", String(PORT)], { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(`http://localhost:${PORT}${base}/api/health`).then((r) => r.ok).catch(() => false);
    if (ok) return server;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  server.kill();
  throw new Error("Сервер не запустился.");
}

const redirectPage = (to) => `<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${to}"><link rel="canonical" href="${to}"><a href="${to}">${to}</a>\n`;

async function collect(token) {
  const pages = new Map([["/kk", ""], ["/ru", ""], ["/redaksia", ""], ["/kk/kabinet/kiru", ""], ["/ru/kabinet/kiru", ""]]);
  const files = new Set(["/kk/rss.xml", "/ru/rss.xml"]);
  const queue = [...pages.keys()];
  const broken = [];

  const visit = async (page) => {
    const response = await fetch(`http://localhost:${PORT}${base}${serverAddress(page)}`, { redirect: "manual", headers: { cookie: `redaksia_session=${token}`, "user-agent": "demo" } });
    const add = (address, from) => {
      if (pages.has(address)) return;
      pages.set(address, from);
      queue.push(address);
      // Очередь объявлений в панели рисует браузер, ссылок в готовой странице нет. Сами страницы нужны.
      const [, number] = address.match(/^\/kk\/jazbalar\/(\d+)$/) ?? [];
      if (number) add(`/redaksia/jazbalar/${number}`, address);
    };
    if (response.status >= 300 && response.status < 400) {
      const to = new URL(response.headers.get("location"), `http://localhost:${PORT}`).pathname;
      put(`${page}.html`, redirectPage(to));
      add(to.slice(base.length), page);
      return;
    }
    if (!response.ok) return void broken.push(`${response.status} ${page}, ссылка на ${pages.get(page)}`);
    const html = await response.text();
    put(`${page}.html`, html);
    for (const [, raw] of html.matchAll(/\s(?:href|content|src)="([^"]+)"/g)) {
      const link = raw.replace(/&amp;/g, "&").replace(site, base);
      if (!link.startsWith(`${base}/`)) continue;
      const [address] = link.slice(base.length).split(/[?#]/);
      if (/^\/(?:_next|media|brand)\//.test(address)) continue;
      if (address.startsWith("/og/") || /\.(?:svg|png|webmanifest|xml|ico)$/.test(address)) files.add(address);
      else {
        if (link.includes("?") && !LIVE.test(address)) broken.push(`параметры в ссылке ${link}, страница ${page}`);
        add(address, page);
      }
    }
  };
  const worker = async () => {
    for (let page = queue.pop(); page; page = queue.pop()) await visit(page);
  };
  // Второй заход забирает то, что первые страницы добавили в очередь, пока остальные работники уже закончили.
  while (queue.length) await Promise.all(Array.from({ length: 4 }, worker));

  for (const address of files) {
    const response = await fetch(`http://localhost:${PORT}${base}${address.replace(/^(\/og\/.+)\.jpg$/, "$1")}`);
    if (!response.ok) broken.push(`${response.status} ${address}`);
    else if (address.endsWith(".xml")) put(address, (await response.text()).replace(/(\/og\/[^"<]+)"/g, '$1.jpg"'));
    else put(address, Buffer.from(await response.arrayBuffer()));
  }
  const lost = await fetch(`http://localhost:${PORT}${base}/kk/joq-bet`);
  put("404.html", await lost.text());
  return { pages: pages.size, files: files.size, broken };
}

/** Снимки в нескольких размерах: телефон не качает картинку для большого экрана. */
async function pictures() {
  const from = path.join(root, "seed-media");
  const to = path.join(out, "media", "seed");
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).filter((file) => file.endsWith(".webp"))) {
    cpSync(path.join(from, name), path.join(to, name));
    await Promise.all(WIDTHS.map((width) => sharp(path.join(from, name)).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(to, name.replace(/\.webp$/, `-${width}.webp`)))));
  }
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));

/** Каждая ссылка и картинка на готовых страницах должна вести к файлу. */
function check() {
  const lost = new Map();
  for (const file of walk(out).filter((name) => name.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    const links = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
    const sets = [...html.matchAll(/\s(?:srcSet|imageSrcSet|srcset|imagesrcset)="([^"]+)"/gi)].flatMap((match) => match[1].split(",").map((part) => part.trim().split(" ")[0]));
    for (const raw of new Set([...links, ...sets])) {
      const link = raw.replace(/&amp;/g, "&").replace(site, base);
      if (link.startsWith("/") && !link.startsWith("//")) {
        if (!link.startsWith(`${base}/`) || !resolveFile(link.slice(base.length).split(/[?#]/)[0])) lost.set(link, path.relative(out, file));
      }
    }
  }
  return [...lost].map(([link, file]) => `нет файла ${link}, страница ${file}`);
}

async function build() {
  const started = Date.now();
  const step = (text) => console.log(`${String(Math.round((Date.now() - started) / 1000)).padStart(4)} с  ${text}`);
  if (!flags.has("--skip-build")) {
    step("собираю сайт");
    node([path.join("node_modules", "next", "dist", "bin", "next"), "build"]);
  }
  step("готовлю временную базу");
  for (const dir of ["pg", "storage", "site"]) rmSync(path.join(work, dir), { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  tsx("src/server/db/migrate.ts");
  tsx("src/server/db/seed.ts");
  const session = path.join(work, "session.json");
  tsx("scripts/demo-data.ts", session);
  const { token } = JSON.parse(readFileSync(session, "utf8"));
  rmSync(session);

  step("сохраняю страницы");
  const server = await startServer();
  let result;
  try {
    result = await collect(token);
  } finally {
    server.kill();
  }
  cpSync(path.join(root, ".next", "static"), path.join(out, "_next", "static"), { recursive: true });
  cpSync(path.join(root, "public"), out, { recursive: true });
  step("уменьшаю снимки");
  await pictures();

  // Без этой отметки GitHub пропустил бы папку _next.
  writeFileSync(path.join(out, ".nojekyll"), "");
  const home = readFileSync(path.join(out, "kk.html"), "utf8");
  const head = [...home.matchAll(/<meta (?:property="og:|name="(?:description|twitter:))[^>]*>/g)].map((match) => match[0]).join("");
  const title = home.match(/<title>[^<]*<\/title>/)?.[0] ?? "";
  writeFileSync(path.join(out, "index.html"), `<!DOCTYPE html><html lang="kk"><head><meta charset="utf-8">${title}${head}<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${base}/kk"><script>location.replace("${base}/kk")</script></head><body><a href="${base}/kk">Аягөз жаңалықтары</a></body></html>\n`);
  // Рядом с janalyq.html есть папка janalyq/: кладём страницу и туда, тогда открываются оба адреса.
  for (const file of walk(out).filter((name) => name.endsWith(".html") && existsSync(name.slice(0, -5)))) cpSync(file, path.join(file.slice(0, -5), "index.html"));

  const problems = [...result.broken, ...check()];
  const size = walk(out).reduce((sum, file) => sum + statSync(file).size, 0);
  step(`готово: ${result.pages} страниц, ${Math.round(size / 1048576)} МБ, замечаний: ${problems.length}`);
  for (const problem of problems.slice(0, 40)) console.log(`  ${problem}`);
  if (problems.length) process.exitCode = 1;
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".xml": "application/xml" };

function serve() {
  const port = 3043;
  createServer((request, response) => {
    const { pathname } = new URL(request.url, `http://localhost:${port}`);
    const inside = pathname === base || pathname.startsWith(`${base}/`);
    const file = inside ? resolveFile(pathname.slice(base.length) || "/") : null;
    response.writeHead(file ? 200 : 404, { "Content-Type": TYPES[path.extname(file ?? "404.html")] ?? "application/octet-stream" });
    response.end(readFileSync(file ?? path.join(out, "404.html")));
  }).listen(port, () => console.log(`http://localhost:${port}${base}/`));
}

/** Вход в GitHub бывает настроен только у самого проекта, а страницы уходят из своей папки: передаём настройку туда. */
function access() {
  try {
    return git(["config", "--local", "--get-regexp", "^credential"]).split("\n").flatMap((line) => ["-c", line.replace(/^(\S+) /, "$1=")]);
  } catch {
    return [];
  }
}

/** В ветке gh-pages всегда одна запись: это готовые страницы, история у них ни к чему. */
function push() {
  if (!existsSync(path.join(out, "index.html"))) throw new Error("Сначала соберите страницы: npm run demo.");
  const author = [git(["config", "user.name"]), git(["config", "user.email"])];
  rmSync(path.join(out, ".git"), { recursive: true, force: true });
  git(["init", "--quiet", "--initial-branch=gh-pages"], out);
  git(["config", "core.autocrlf", "false"], out);
  git(["add", "--all"], out);
  git(["-c", `user.name=${author[0]}`, "-c", `user.email=${author[1]}`, "commit", "--quiet", "--message", `Показательная версия, ${git(["rev-parse", "--short", "HEAD"])}`], out);
  git([...access(), "push", "--force", "--quiet", remote, "gh-pages"], out);
  console.log(`Выложено: ${site}/`);
}

if (flags.has("--serve")) serve();
else if (flags.has("--push")) push();
else await build();
