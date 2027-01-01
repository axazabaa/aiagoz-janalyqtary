import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setStatusAction } from "@/app/(desk)/redaksia/actions";
import Link from "@/components/Link";
import { ArticleForm } from "@/components/desk/ArticleForm";
import { Submit } from "@/components/desk/fields";
import { Saved } from "@/components/desk/Saved";
import { isUuid } from "@/lib/ids";
import { formatDay, formatMoment } from "@/lib/time";
import { getForDesk, listIssues } from "@/server/articles";
import { canEditArticle, canPublish, ForbiddenError } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { getRubrics } from "@/server/queries";

export const metadata: Metadata = { title: "Мақала" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EditArticlePage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const isNew = id === "jana";
  if (!isNew && !isUuid(id)) notFound();

  const article = isNew
    ? null
    : await getForDesk(user, id).catch((error) => {
        if (error instanceof ForbiddenError) return null;
        throw error;
      });
  if (!isNew && !article) notFound();

  const [rubrics, issues] = await Promise.all([getRubrics(), listIssues(true)]);
  const publisher = canPublish(user);
  const editable = !article || canEditArticle(user, article);
  const scheduled = article?.status === "published" && article.publishedAt && article.publishedAt > new Date();

  return (
    <>
      <Link href="/redaksia" className="font-semibold text-kok underline underline-offset-4">Мақалаларға қайту</Link>
      <h1 className="head mt-3 mb-6 text-[2.25rem]">{article ? article.titleKk : "Жаңа мақала"}</h1>
      <Saved code={(await searchParams).saqtaldy} />
      {scheduled && article.publishedAt && <p className="mb-6 bg-[#dbe6fb] px-4 py-3 font-semibold">Мақала {formatMoment(article.publishedAt, "kk")} өзі сайтқа шығады.</p>}

      {article && (
        <div className="mb-8 flex flex-wrap items-center gap-3">
          {article.status === "published" && !scheduled ? (
            <Link href={`/kk/maqala/${article.slug}`} className="button button-quiet">Сайттан көру</Link>
          ) : (
            <Link href={`/redaksia/maqala/${article.id}/korinis`} className="button button-quiet">Қалай шығатынын көру</Link>
          )}
          {publisher && (
            <form action={setStatusAction}>
              <input type="hidden" name="id" value={article.id} />
              <input type="hidden" name="status" value={article.status === "archived" ? "draft" : "archived"} />
              <Submit className="button button-quiet">
                {article.status === "published" ? "Сайттан алу" : article.status === "archived" ? "Мұрағаттан қайтару" : "Мұрағатқа салу"}
              </Submit>
            </form>
          )}
        </div>
      )}

      {editable ? (
        <ArticleForm
          key={article?.updatedAt.getTime() ?? "new"}
          article={article}
          canPublish={publisher}
          rubrics={rubrics.map((rubric) => ({ value: String(rubric.id), label: rubric.nameKk }))}
          issues={issues.map((issue) => ({ value: String(issue.id), label: `№ ${issue.number} (${issue.totalNumber}), ${formatDay(issue.publishedOn, "kk")}` }))}
        />
      ) : (
        <p className="text-lg">Мақала редактордың қарауында немесе сайтқа шықты. Өзгерту керек болса, редакторға айтыңыз.</p>
      )}
    </>
  );
}
