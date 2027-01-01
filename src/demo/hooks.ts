"use client";

import { useSyncExternalStore } from "react";
import { type Data, read, subscribe } from "./store";

/** Пока страница не ожила в браузере, данных нет: готовая страница у всех одна и та же. */
export const useDemo = (): Data | null => useSyncExternalStore<Data | null>(subscribe, read, () => null);

const still = () => () => {};

/** Параметры адреса. null – страница ещё не ожила. */
export function useQuery(): URLSearchParams | null {
  const search = useSyncExternalStore<string | null>(still, () => window.location.search, () => null);
  return search === null ? null : new URLSearchParams(search);
}

let clock = 0;
const time = () => (clock ||= Date.now());
const tick = (listener: () => void) => {
  const timer = setInterval(() => {
    clock = Date.now();
    listener();
  }, 30_000);
  return () => clearInterval(timer);
};

/** Текущее время, обновляется раз в полминуты. До оживления страницы – время, когда её собрали. */
export const useNow = (builtAt = 0): Date => new Date(useSyncExternalStore(tick, time, () => builtAt));
