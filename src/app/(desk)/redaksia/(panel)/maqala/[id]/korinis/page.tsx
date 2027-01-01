import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { ArticleView } from "@/components/news/ArticleView";
import { isUuid } from "@/lib/ids";
import { getPreview } from "@/server/articles";
import { ForbiddenError } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Қалай шығады" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Статья глазами читателя до публикации. Видят только редакция и сам автор. */
export default async function PreviewPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const locale = (await searchParams).til === "ru" ? "ru" : "kk";
  const article = await getPreview(user, id, locale).catch((error) => {
    if (error instanceof ForbiddenError) return null;
    throw error;
  });
  if (!article) notFound();
  const tab = "flex min-h-11 items-center rounded-full bg-white px-4 font-semibold ring-1 ring-line ring-inset hover:bg-aspan aria-[current=page]:bg-kok aria-[current=page]:text-white";

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link href={`/redaksia/maqala/${id}`} className="font-semibold text-kok underline underline-offset-4">Түзетуге қайту</Link>
        <nav aria-label="Тіл" className="flex gap-2">
          <Link href={`/redaksia/maqala/${id}/korinis`} aria-current={locale === "kk" ? "page" : undefined} className={tab}>Қазақша</Link>
          <Link href={`/redaksia/maqala/${id}/korinis?til=ru`} aria-current={locale === "ru" ? "page" : undefined} className={tab}>Орысша</Link>
        </nav>
      </div>
      <p className="mb-6 bg-[#fff1cc] px-4 py-3">Бұл – сақталған соңғы нұсқа. Оқырман мақаланы сайтқа шығарғаннан кейін ғана көреді.</p>
      <div className="bg-white px-5 py-8 sm:px-10 sm:py-12">
        <ArticleView article={article} locale={locale} />
      </div>
    </>
  );
}
