"use client";

import { useActionState } from "react";
import { saveArticleAction } from "@/app/(desk)/redaksia/actions";
import { toLocal } from "@/lib/time";
import type { Article } from "@/server/db/schema";
import { BodyField } from "./BodyField";
import { Check, Field, FormError, ImageField, Submit } from "./fields";

type Option = { value: string; label: string };
type Props = { article: Article | null; rubrics: Option[]; issues: Option[]; canPublish: boolean };

const BODY_HINT = "Бос жол – жаңа абзац. Дәйексөздің астына «— Аты-жөні» деп жазсаңыз, кім айтқаны көрінеді. Кесте жолы: | а | б |";

const FOCUS: Option[] = [
  { value: "50% 15%", label: "Жоғарғы жағы (портрет)" },
  { value: "50% 35%", label: "Ортасынан сәл жоғары" },
  { value: "50% 50%", label: "Дәл ортасы" },
  { value: "50% 75%", label: "Төменгі жағы" },
];

export function ArticleForm({ article, rubrics, issues, canPublish }: Props) {
  const [state, action] = useActionState(saveArticleAction, null);
  const focus = article?.coverFocus ?? "50% 35%";
  const focusOptions = FOCUS.some((option) => option.value === focus)
    ? FOCUS
    : [{ value: focus, label: "Қазіргі күйі" }, ...FOCUS];

  return (
    <form action={action} className="grid items-start gap-8 lg:grid-cols-[1fr_21rem]">
      <input type="hidden" name="id" value={article?.id ?? ""} />
      <input type="hidden" name="seen" value={article?.updatedAt.getTime() ?? ""} />
      <div className="space-y-8">
        <FormError state={state} />
        <fieldset className="space-y-4 bg-white p-5 sm:p-7">
          <legend className="sr-only">Қазақша мәтін</legend>
          <h2 className="head text-[1.5rem]">Қазақша</h2>
          <Field name="titleKk" label="Тақырып" state={state} initial={article?.titleKk} required />
          <Field name="leadKk" label="Қысқаша мазмұны" state={state} initial={article?.leadKk} rows={2} hint="Тақырыптың астында және тізімде көрінеді." />
          <BodyField name="bodyKk" label="Мәтін" lang="kk" state={state} initial={article?.bodyKk} rows={16} required hint={BODY_HINT} />
        </fieldset>
        <fieldset className="space-y-4 bg-white p-5 sm:p-7" lang="ru">
          <legend className="sr-only">Орысша мәтін</legend>
          <h2 className="head text-[1.5rem]">На русском</h2>
          <p className="text-soft">Если оставить пустым, на русской версии покажем казахский текст с пометкой.</p>
          <Field name="titleRu" label="Заголовок" state={state} initial={article?.titleRu} />
          <Field name="leadRu" label="Коротко о чём" state={state} initial={article?.leadRu} rows={2} />
          <BodyField name="bodyRu" label="Текст" lang="ru" state={state} initial={article?.bodyRu} rows={12} />
        </fieldset>
      </div>

      <div className="space-y-6 lg:sticky lg:top-6">
        <div className="space-y-3 bg-white p-5">
          <Submit name="intent" value="save" className={canPublish && article?.status !== "published" ? "button button-quiet w-full" : "button w-full"}>
            Сақтау
          </Submit>
          {canPublish && article?.status !== "published" && (
            <Submit name="intent" value="publish" className="button w-full">Сақтап, сайтқа шығару</Submit>
          )}
          {canPublish && (
            <Field name="publishAt" label="Шығатын күні мен уақыты" type="datetime-local" state={state} initial={article?.publishedAt ? toLocal(article.publishedAt) : ""} hint="Бос болса, бірден шығады. Алдағы уақытты қойсаңыз, мақала сол сағатта өзі ашылады." />
          )}
          {!canPublish && <p className="text-[0.9375rem] text-soft">Дайын мәтінді редактор тексеріп, сайтқа шығарады.</p>}
        </div>
        <div className="space-y-4 bg-white p-5">
          <Field name="rubricId" label="Рубрика" state={state} initial={String(article?.rubricId ?? rubrics[0]?.value ?? "")} options={rubrics} required />
          <Field name="issueId" label="Газет нөмірі" state={state} initial={String(article?.issueId ?? "")} options={[{ value: "", label: "Тек сайтта" }, ...issues]} />
          <Field name="author" label="Авторы" state={state} initial={article?.author} />
          <Field name="source" label="Дереккөзі" state={state} initial={article?.source} />
          <Field name="sourceUrl" label="Дереккөздің сілтемесі" type="url" state={state} initial={article?.sourceUrl} />
          {canPublish && (
            <div>
              <Check name="isLead" label="Басты беттегі бірінші мақала" state={state} initial={article?.isLead} />
              <Check name="isPinned" label="Рубриканың басында тұрсын" state={state} initial={article?.isPinned} />
            </div>
          )}
        </div>
        <div className="space-y-4 bg-white p-5">
          <ImageField name="cover" label="Сурет" state={state} initial={article?.cover} />
          <Field name="coverFocus" label="Қиғанда қай жері көрінсін" state={state} initial={focus} options={focusOptions} />
          <Field name="captionKk" label="Сурет түсіндірмесі" state={state} initial={article?.captionKk} />
          <Field name="captionRu" label="Подпись на русском" state={state} initial={article?.captionRu} />
        </div>
        <div className="bg-white p-5">
          <Field name="slug" label="Беттің мекенжайы" state={state} initial={article?.slug} hint="Бос қалдырсаңыз, тақырыптан өзі құралады. Сайтқа шыққан соң өзгертпеген дұрыс." />
        </div>
      </div>
    </form>
  );
}
