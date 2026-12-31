"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function DeskNav({ items }: { items: { href: string; label: string; count?: number }[] }) {
  const pathname = usePathname();
  const isCurrent = (href: string) =>
    href === "/redaksia" ? pathname === href || pathname.startsWith("/redaksia/maqala") : pathname.startsWith(href);
  return (
    <nav aria-label="Редакция мәзірі">
      <ul className="flex flex-wrap">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isCurrent(item.href) ? "page" : undefined}
              className="flex min-h-11 items-center rounded-md px-3 font-bold hover:bg-white/12 aria-[current=page]:bg-white aria-[current=page]:text-kok"
            >
              {item.label}
              {item.count ? <span className="ml-1.5 rounded-full bg-al px-2 text-sm text-white">{item.count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
