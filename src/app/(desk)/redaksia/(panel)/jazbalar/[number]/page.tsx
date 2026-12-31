import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blockReaderAction } from "@/app/(desk)/redaksia/post-actions";
import { DecisionForm } from "@/components/desk/DecisionForm";
import { Submit } from "@/components/desk/fields";
import { Saved } from "@/components/desk/Saved";
import { Gallery } from "@/components/news/Gallery";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import { formatPrice, postRubricName } from "@/lib/post-rubrics";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { isLive } from "@/server/posts/flow";
import { getPostForDesk } from "@/server/posts/posts";

export const metadata: Metadata = { title: "Жазба" };

const VERDICT = { ok: "Ескерту жоқ", fix: "Автор түзетуі керек", editor: "Редактор қарасын" };
const SENDER = { reader: "Автор", moderator: "Модератор", editor: "Редактор" };

type Props = { params: Promise<{ number: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function DeskPostPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { number } = await params;
  if (!isEditor(user) || !/^\d{1,9}$/.test(number)) notFound();
  const data = await getPostForDesk(user, Number(number));
  if (!data) notFound();
  const { post, reader, photos, messages, checks, reports } = data;
  const t = getPostText("kk");
  const price = formatPrice(post, "kk");
  const live = isLive(post);
  const last = checks[0];

  return (
    <>
      <Link href="/redaksia/jazbalar" className="font-semibold text-kok underline underline-offset-4">Жазбаларға қайту</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-4">
        <h1 className="head text-[2.25rem]">{post.title}</h1>
        <StatusBadge post={post} t={t} />
      </div>
      <Saved show={(await searchParams).saqtaldy === "1"} />
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <section className="bg-white p-5 sm:p-7">
            <p className="font-bold text-al">{postRubricName(post.rubric, "kk")}</p>
            {price && <p className="head mt-1 text-[1.625rem] text-jasyl">{price}</p>}
            <p className="mt-3 text-lg whitespace-pre-line">{post.text}</p>
            {post.sourceUrl && <p className="mt-3">Дереккөзі: <a href={post.sourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="break-all text-kok underline">{post.sourceUrl}</a></p>}
            <div className="mt-5"><Gallery photos={photos.map((photo) => ({ path: photo.path, credit: photo.credit }))} labels={getDictionary("kk").gallery} /></div>
            {post.video && <video src={post.video} controls preload="metadata" className="mt-4 max-h-96 w-full bg-ink" />}
          </section>
          <section className="bg-white p-5 sm:p-7">
            <h2 className="head mb-4 text-[1.5rem]">Хат алмасу</h2>
            <ol className="space-y-3">
              {messages.map((message) => (
                <li key={message.id} className={`rounded-lg px-4 py-3 ${message.sender === "reader" ? "bg-aspan" : message.sender === "editor" ? "bg-[#fff1cc]" : "bg-[#f3f7fa]"}`}>
                  <span className="block text-sm font-semibold text-soft">{SENDER[message.sender]}</span>
                  <span className="whitespace-pre-line">{message.textKk}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <div className="space-y-6">
          {reports.length > 0 && (
            <section className="bg-al p-5 text-white">
              <h2 className="mb-2 font-bold">Оқырман шағымы</h2>
              <ul className="list-disc space-y-1 pl-5">{reports.map((report) => <li key={report.id}>{report.reason}</li>)}</ul>
            </section>
          )}
          {last && (
            <section className="bg-white p-5">
              <h2 className="font-bold">Модератордың пікірі: {VERDICT[last.verdict]}</h2>
              <p className="text-[0.9375rem] text-soft">{last.engine === "rules" ? "Қарапайым ереже тексерді, ИИ қосылмаған." : `ИИ тексерді: ${last.engine}`}</p>
              <ul className="mt-3 space-y-1.5">
                {last.items.filter((item) => item.level !== "ok").map((item) => <li key={`${item.id}-${item.kk}`} className="border-l-0 pl-0">{item.kk}</li>)}
              </ul>
              {last.note && <p className="mt-3 rounded bg-[#fff1cc] px-3 py-2">{last.note}</p>}
              {photos.length > 0 && last.engine === "rules" && <p className="mt-3 rounded bg-[#fff1cc] px-3 py-2">Суреттерді өзіңіз қараңыз: ереже оларды көрмейді.</p>}
            </section>
          )}
          <DecisionForm number={post.number} live={live} closed={post.status === "rejected" || post.status === "removed"} />
          <section className="bg-white p-5">
            <h2 className="font-bold">Автор</h2>
            <p>{post.contactName}{post.place && `, ${post.place}`}</p>
            {post.contactPhone && <p><a href={`tel:${post.contactPhone}`} className="font-semibold text-kok underline underline-offset-4">{formatPhone(post.contactPhone)}</a></p>}
            {live && post.expiresAt && <p className="mt-1 text-soft">{timeLeft(post.expiresAt, new Date(), t)}, {t.views(post.views)}</p>}
            {live && <p className="mt-2"><Link href={`/kk/jazbalar/${post.number}`} className="font-semibold text-kok underline underline-offset-4">Сайттан көру</Link></p>}
            {reader && (
              <form action={blockReaderAction} className="mt-3 border-t border-line pt-3">
                <input type="hidden" name="readerId" value={reader.id} />
                <input type="hidden" name="blocked" value={reader.isBlocked ? "0" : "1"} />
                <Submit className="min-h-11 font-semibold text-al underline underline-offset-4">{reader.isBlocked ? "Бұғаттан шығару" : "Авторды бұғаттау"}</Submit>
              </form>
            )}
          </section>
        </div>
      </div>
    </>
  );
}