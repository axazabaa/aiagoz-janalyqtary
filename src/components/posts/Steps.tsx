/** Шаги объявления: видно, что уже сделано и что впереди. В бесплатном разделе шагов три, без оплаты. */
export function Steps({ names, current }: { names: string[]; current: number }) {
  return (
    <ol className={`my-7 grid gap-2 ${names.length === 3 ? "grid-cols-3" : "grid-cols-4"}`}>
      {names.map((name, i) => (
        <li key={name} aria-current={i === current ? "step" : undefined} className={`border-t-4 pt-2 text-sm sm:text-base ${i < current ? "border-jasyl" : i === current ? "border-kok font-bold" : "border-line text-soft"}`}>
          {i + 1}. {name}
        </li>
      ))}
    </ol>
  );
}
