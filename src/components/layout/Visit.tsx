"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Сообщает серверу, что открыли ещё одну страницу. Кто именно – не сообщает. */
export function Visit() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    void fetch("/api/view", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"page":true}', keepalive: true }).catch(() => {});
  }, [pathname]);
  return null;
}
