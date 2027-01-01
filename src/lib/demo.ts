/**
 * Показательная версия: готовые страницы на GitHub Pages, сервера и базы у неё нет.
 * Включается только при сборке командой npm run demo. В обычной сборке здесь false,
 * а вместо папки demo стоят пустышки из demo/off.ts.
 */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

/** Папка сайта внутри адреса: у GitHub Pages это имя репозитория. */
export const BASE = process.env.NEXT_PUBLIC_BASE ?? "";

/** Картинка в обычном <img>: к next/image папку сайта добавляет сборка, здесь это делаем сами. */
export const asset = (path: string): string => (path.startsWith("/") ? BASE + path : path);

/** Объявления, которые завели в браузере, получают номера больше этого. У остальных есть готовые страницы. */
export const DEMO_FROM = 100;
