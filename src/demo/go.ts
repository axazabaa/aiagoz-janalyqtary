import { BASE } from "@/lib/demo";

/** Переход на другую страницу. Дальше выполнять нечего: браузер уже уходит отсюда. */
export function go(path: string): Promise<never> {
  window.location.assign(BASE + path);
  return new Promise(() => {});
}

/** Короткое сообщение внизу экрана, его показывает Bar. */
export const notify = () => window.dispatchEvent(new Event("korsetu"));
