import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setStatusAction } from "@/app/(desk)/redaksia/actions";
import { ArticleForm } from "@/components/desk/ArticleForm";
import { Submit } from "@/components/desk/fields";
import { Saved } from "@/components/desk/Saved";
import { formatDay } from "@/lib/time";
import { getForDesk } from "@/server/articles";
import { canEditArticle, canPublish, ForbiddenError } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { getIssues, getRubrics } from "@/server/queries";

export const metadata: Metadata = { title: "Мақала" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function EditArticlePage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const isNew = id === "jana";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const article = isNew
    ? null
    : await getForDesk(user, id).catch((error) => {
        if (error instanceof ForbiddenError) return null;
        throw error;
      });
  if (!isNew && !article) notFound();

  const [rubrics, issues] = await Promise.all([getRubrics(), getIssues()]);
  const saved = (await searchParams).saqtaldy === "1";
  const publisher = canPublish(user);
  const editable = !article || canEditArticle(user, article);

  return (
    <>
      <Link href="/redaksia" className="font-semibold text-kok underline underline-offset-4">Мақалаларға қайту</Link>
      <h1 className="head mt-3 mb-6 text-[2.25rem]">{article ? article.titleKk : "Жаңа мақала"}</h1>
      <Saved show={saved} />

      {article && (
        <div className="mb-8 flex flex-wrap items-center gap-3">
          {article.status === "published" && (
            <Link href={`/kk/maqala/${article.slug}`} className="button button-quiet">Сайттан көру</Link>
          )}
          {publisher && (
            <form action={setStatusAction}>
              <input type="hidden" name="id" value={article.id} />
              <input type="hidden" name="status" value={article.status === "published" ? "archived" : article.status === "archived" ? "draft" : "archived"} />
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
