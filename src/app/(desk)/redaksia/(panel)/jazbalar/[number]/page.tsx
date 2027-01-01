import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blockReaderAction, forgetReaderAction } from "@/app/(desk)/redaksia/post-actions";
import { ConfirmForm } from "@/components/desk/ConfirmForm";
import { DecisionForm } from "@/components/desk/DecisionForm";
import { Submit } from "@/components/desk/fields";
import { Saved } from "@/components/desk/Saved";
import { Gallery } from "@/components/news/Gallery";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import { formatPrice, postRubricName } from "@/lib/post-rubrics";
import { formatMoment } from "@/lib/time";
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
  const { post, reader, photos, messages, checks, reports, orders } = data;
  const t = getPostText("kk");
  const price = formatPrice(post, "kk");
  const live = isLive(post);
  const last = checks[0];
  const byReader = post.status === "removed" && post.removedBy === "reader";

  return (
    <>
      <Link href="/redaksia/jazbalar" className="font-semibold text-kok underline underline-offset-4">Жазбаларға қайту</Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-4">
        <h1 className="head text-[2.25rem]">{post.title}</h1>
        <StatusBadge post={post} t={t} />
      </div>
      <Saved code={(await searchParams).saqtaldy} />
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <section className="bg-white p-5 sm:p-7">
            <p className="font-bold text-al">{postRubricName(post.rubric, "kk")}</p>
            {price && <p className="head mt-1 text-[1.625rem] text-jasyl">{price}</p>}
            <p className="mt-3 text-lg break-words whitespace-pre-line">{post.text}</p>
            {post.sourceUrl && <p className="mt-3">Дереккөзі: <a href={post.sourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="break-all text-kok underline">{post.sourceUrl}</a></p>}
            <div className="mt-5"><Gallery photos={photos.map((photo) => ({ path: photo.path, credit: photo.credit }))} labels={getDictionary("kk").gallery} /></div>
            {post.video && <video src={post.video} controls preload="metadata" className="mt-4 max-h-96 w-full bg-ink" />}
          </section>
          <section className="bg-white p-5 sm:p-7">
            <h2 className="head mb-4 text-[1.5rem]">Хат алмасу</h2>
            {messages.length === 0 && <p>Әзірге хабар жоқ.</p>}
            <ol className="space-y-3">
              {messages.map((message) => (
                <li key={message.id} className={`rounded-lg px-4 py-3 ${message.sender === "reader" ? "bg-aspan" : message.sender === "editor" ? "bg-[#fff1cc]" : "bg-[#f3f7fa]"}`}>
                  <span className="block text-sm font-semibold text-soft">{SENDER[message.sender]}, {formatMoment(message.createdAt, "kk")}</span>
                  <span className="break-words whitespace-pre-line">{message.textKk}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <div className="space-y-6">
          {reports.length > 0 && (
            <section className="bg-al p-5 text-white">
              <h2 className="mb-2 font-bold">Оқырман шағымы</h2>
              <ul className="list-disc space-y-1 pl-5">{reports.map((report) => <li key={report.id} className="break-words">{report.reason}</li>)}</ul>
            </section>
          )}
          {post.askedAt && <p className="bg-al p-5 font-semibold text-white">Автор сізге жазды. Хат алмасуды оқып, жауап беріңіз.</p>}
          {last && (
            <section className="bg-white p-5">
              <h2 className="font-bold">Модератордың пікірі: {VERDICT[last.verdict]}</h2>
              <p className="text-[0.9375rem] text-soft">{last.engine === "rules" ? "Қарапайым ереже тексерді." : `ИИ тексерді: ${last.engine}`}</p>
              <ul className="mt-3 space-y-1.5">
                {last.items.filter((item) => item.level !== "ok").map((item) => <li key={`${item.id}-${item.kk}`}>{item.kk}</li>)}
              </ul>
              {last.note && <p className="mt-3 rounded bg-[#fff1cc] px-3 py-2">{last.note}</p>}
              {photos.length > 0 && last.engine === "rules" && <p className="mt-3 rounded bg-[#fff1cc] px-3 py-2">Суреттерді өзіңіз қараңыз: ереже оларды көрмейді.</p>}
            </section>
          )}
          {byReader ? (
            <p className="bg-white p-5">Автор жазбаны өзі алып тастады. Оны қайта шығаруға болмайды.</p>
          ) : (
            <DecisionForm number={post.number} seen={post.updatedAt.getTime()} live={live} closed={post.status === "rejected" || post.status === "removed"} approved={post.status === "awaiting_payment"} />
          )}
          <section className="bg-white p-5">
            <h2 className="font-bold">Автор</h2>
            <p>{post.contactName}{post.place && `, ${post.place}`}</p>
            {post.contactPhone && <p><a href={`tel:${post.contactPhone}`} className="font-semibold text-kok underline underline-offset-4">{formatPhone(post.contactPhone)}</a></p>}
            {reader && reader.phone !== post.contactPhone && reader.phone.startsWith("+") && <p className="text-[0.9375rem] text-soft">Кабинетке {formatPhone(reader.phone)} нөмірімен кіреді.</p>}
            {live && post.expiresAt && <p className="mt-1 text-soft">{timeLeft(post.expiresAt, new Date(), t)}, {t.views(post.views)}</p>}
            {live && <p className="mt-2"><Link href={`/kk/jazbalar/${post.number}`} className="font-semibold text-kok underline underline-offset-4">Сайттан көру</Link></p>}
            {reader && (
              <div className="mt-3 flex flex-wrap items-center gap-x-5 border-t border-line pt-3">
                <form action={blockReaderAction}>
                  <input type="hidden" name="readerId" value={reader.id} />
                  <input type="hidden" name="blocked" value={reader.isBlocked ? "0" : "1"} />
                  <Submit className="min-h-11 font-semibold text-al underline underline-offset-4">{reader.isBlocked ? "Бұғаттан шығару" : "Авторды бұғаттау"}</Submit>
                </form>
                <ConfirmForm
                  action={forgetReaderAction}
                  fields={{ readerId: reader.id }}
                  label="Деректерін өшіру"
                  question="Телефоны, барлық жазбасы, суреттері мен хат алмасуы біржола өшеді."
                  sure="Иә, өшіру"
                />
              </div>
            )}
          </section>
          {orders.length > 0 && (
            <section className="bg-white p-5">
              <h2 className="font-bold">Төлемдері</h2>
              <ul className="mt-2 space-y-1.5">
                {orders.map((order) => (
                  <li key={order.id} className="flex justify-between gap-4">
                    <span>{t.tenge(order.amount)}, {order.hours} сағат</span>
                    <span className="text-soft">{t.billStatus[order.status]}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2"><Link href="/redaksia/tolemder" className="font-semibold text-kok underline underline-offset-4">Төлемдерге өту</Link></p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
