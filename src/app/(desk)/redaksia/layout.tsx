import type { Metadata } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "@/app/fonts";
import { DEMO } from "@/lib/demo";
import "@/app/globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Редакция", template: "%s | Редакция" },
  robots: { index: false, follow: false },
};

export default function DeskRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="kk" className={fontVariables} suppressHydrationWarning={DEMO}>
      <body className="min-h-dvh bg-[#f3f7fa]">{children}</body>
    </html>
  );
}
