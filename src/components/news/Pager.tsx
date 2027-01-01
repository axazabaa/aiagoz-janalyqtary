import Link from "@/components/Link";

type Props = {
  page: number;
  hasNext: boolean;
  /** Остальные параметры адреса: рубрика, запрос. */
  path: string;
  query?: Record<string, string | undefined>;
  labels: { back: string; next: string; page: string };
};

/** Номер страницы из адреса: ?bet=2. Всё непонятное – первая страница. */
export const pageFrom = (value: string | string[] | undefined, max = 1000): number => {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, max) : 1;
};

/** Листание страниц. Работает без JavaScript, поэтому весь архив доступен и поисковикам. */
export function Pager({ page, hasNext, path, query = {}, labels }: Props) {
  if (page === 1 && !hasNext) return null;
  const href = (to: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) search.set(key, value);
    if (to > 1) search.set("bet", String(to));
    return search.size ? `${path}?${search}` : path;
  };
  return (
    <nav aria-label={labels.page} className="mt-8 flex flex-wrap items-center gap-4">
      {page > 1 && <Link href={href(page - 1)} rel="prev" className="button button-quiet">{labels.back}</Link>}
      <span className="font-semibold text-soft tabular-nums">{labels.page}: {page}</span>
      {hasNext && <Link href={href(page + 1)} rel="next" className="button button-quiet">{labels.next}</Link>}
    </nav>
  );
}
