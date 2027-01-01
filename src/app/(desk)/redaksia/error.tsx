"use client";

import { useEffect } from "react";
import Link from "@/components/Link";

export default function DeskError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="wrap py-12">
      <h1 className="head text-[2.25rem]">Бұл әрекет орындалмады</h1>
      <p className="mt-3 max-w-[60ch] text-lg">Сіздің рұқсатыңыз жоқ болуы мүмкін немесе серверде қате шықты. Қайталап көріңіз. Қайта-қайта шықса, сайтты жүргізетін маманға айтыңыз.</p>
      <p className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className="button">Қайталау</button>
        <Link href="/redaksia" className="button button-quiet bg-white!">Мақалаларға өту</Link>
      </p>
    </main>
  );
}
