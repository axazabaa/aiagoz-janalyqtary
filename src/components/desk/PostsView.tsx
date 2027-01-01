import Image from "next/image";
import { blockReaderAction, forgetReaderAction, removeSamplesAction } from "@/app/(desk)/redaksia/post-actions";
import Link from "@/components/Link";
import { Gallery } from "@/components/news/Gallery";
import { Pager } from "@/components/news/Pager";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import { isLive } from "@/lib/post-flow";
import { deskPostLink, postLinks } from "@/lib/post-links";
import { formatPrice, postRubricName } from "@/lib/post-rubrics";
import { formatMoment } from "@/lib/time";
import type { Post } from "@/server/db/schema-posts";
import type { getPostForDesk } from "@/server/posts/posts";
import { ConfirmForm } from "./ConfirmForm";
import { DecisionForm } from "./DecisionForm";
import { DeskSearch } from "./DeskSearch";
import { Submit } from "./fields";
import { PAGER } from "./labels";
import { Saved } from "./Saved";

const TABS = [
  { value: "review", label: "Қарау керек" },
  { value: "live", label: "Сайтта" },
  { value: "all", label: "Бәрі" },
] as const;
export type DeskTab = (typeof TABS)[number]["value"];

/** Ищут обычно что-то конкретное, поэтому поиск без вкладки смотрит все объявления. */
export const tabFrom = (value: unknown, query: string): DeskTab => TABS.find((tab) => tab.value === value)?.value ?? (query ? "all" : "review");

export type DeskRow = { post: Post; photo: string | null; reports: number };

/** Очередь объявлений для редактора. */
export function DeskPostsView({ rows, view, query, page, hasNext, code }: { rows: DeskRow[]; view: DeskTab; query: string; page: number; hasNext: boolean; code?: string | string[] }) {
  const t = getPostText("kk");
  return (
    <>
      <Saved code={code} />
      <h1 className="head text-[2.25rem]">Оқырман жазбалары</h1>
      <nav aria-label="Күйі бойынша" className="mt-5 flex flex-wrap items-center gap-2">
        {TABS.map((tab) => (
          <Link key={tab.value} href={`/redaksia/jazbalar?kui=${tab.value}`} aria-current={tab.value === view ? "page" : undefined} className="flex min-h-11 items-center rounded-full bg-white px-4 font-semibold ring-1 ring-line ring-inset hover:bg-aspan aria-[current=page]:bg-kok aria-[current=page]:text-white">
            {tab.label}
          </Link>
        ))}
        {rows.some(({ post }) => post.isSample) && (
          <form action={removeSamplesAction} className="ml-auto">
            <Submit className="min-h-11 font-semibold text-al underline underline-offset-4">Үлгі жазбаларды өшіру</Submit>
          </form>
        )}
      </nav>
      <DeskSearch query={query} hidden={{ kui: view === "review" ? undefined : view }} placeholder="Нөмірі, тақырыбы, аты не телефоны" />
      {rows.length === 0 ? (
        <p className="mt-8 text-lg">{query ? "Ештеңе табылмады." : view === "review" ? "Қарайтын жазба жоқ." : "Мұнда әзірге жазба жоқ."}</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {rows.map(({ post, photo, reports }) => (
            <li key={post.id}>
              <Link href={deskPostLink(post.number)} className="story grid grid-cols-[4rem_1fr] items-center gap-4 px-4 py-3 hover:bg-aspan sm:grid-cols-[4rem_1fr_auto] sm:px-5">
                <span className="relative block aspect-square overflow-hidden rounded bg-aspan">{photo && <Image src={photo} alt="" fill sizes="64px" className="object-cover" />}</span>
                <span>
                  <span className="story-title text-lg font-bold">{post.title}</span>
                  <span className="block text-[0.9375rem] text-soft">
                    № {post.number}, {postRubricName(post.rubric, "kk")}, {post.contactName}, {formatMoment(post.updatedAt, "kk")}
                    {post.isSample && ", үлгі"}
                  </span>
                </span>
                <span className="col-start-2 flex flex-wrap gap-2 sm:col-start-3">
                  {reports > 0 && <span className="rounded bg-al px-2.5 py-1 text-[0.9375rem] font-semibold text-white">Шағым: {reports}</span>}
                  {post.askedAt && <span className="rounded bg-al px-2.5 py-1 text-[0.9375rem] font-semibold text-white">Автор жазды</span>}
                  <StatusBadge post={post} t={t} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} hasNext={hasNext} path="/redaksia/jazbalar" query={{ kui: view, q: query }} labels={PAGER} />
    </>
  );
}

const VERDICT = { ok: "Ескерту жоқ", fix: "Автор түзетуі керек", editor: "Редактор қарасын" };
const SENDER = { reader: "Автор", moderator: "Модератор", editor: "Редактор" };

export type DeskPost = NonNullable<Awaited<ReturnType<typeof getPostForDesk>>>;

/** Одно объявление: текст, переписка, мнение модератора и решение. */
export function DeskPostView({ data, code }: { data: DeskPost; code?: string | string[] }) {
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
      <Saved code={code} />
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
            {live && <p className="mt-2"><Link href={postLinks("kk").open(post.number)} className="font-semibold text-kok underline underline-offset-4">Сайттан көру</Link></p>}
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
