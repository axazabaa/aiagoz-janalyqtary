import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { renewPostAction } from "@/app/(site)/[locale]/actions";
import { PayForm, RemoveButton, ReplyForm } from "@/components/posts/account";
import { SubmitButton } from "@/components/posts/bits";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { Steps } from "@/components/posts/Steps";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPrice, postRubricName } from "@/lib/post-rubrics";
import { formatMoment, isLocale } from "@/lib/time";
import { canPay, payMethods } from "@/server/payments/orders";
import { isFree, isLive } from "@/server/posts/flow";
import { getMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";
import { listPrices } from "@/server/settings";

type Props = { params: Promise<{ locale: string; number: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, number } = await params;
  return { title: isLocale(locale) ? `${getPostText(locale).cabinet}, № ${number.slice(0, 9)}` : undefined, robots: { index: false } };
}

/** Номер текущего шага: сначала для платного раздела, потом для бесплатного. */
const STEP = { needs_author: [1, 1], in_review: [1, 1], awaiting_payment: [2, 2], published: [3, 2], rejected: [1, 1], removed: [3, 2] } as const;

export default async function MyPostPage({ params }: Props) {
  const { locale, number } = await params;
  if (!isLocale(locale) || !/^\d{1,9}$/.test(number)) notFound();
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}`);
  const mine = await getMine(reader, Number(number));
  if (!mine) notFound();
  const { post, photos, messages, orders } = mine;
  const t = getPostText(locale);
  const now = new Date();
  const live = isLive(post, now);
  const free = isFree(post.rubric);
  const closed = post.status === "rejected" || post.status === "removed";
  const [prices, methods] = await Promise.all([listPrices(), payMethods()]);
  const price = formatPrice(post, locale);

  return (
    <>
      <Link href={`/${locale}/kabinet`} className="font-semibold text-kok underline underline-offset-4">{t.myPosts}</Link>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="head text-[clamp(1.875rem,1.3rem+2.4vw,2.75rem)] break-words">{post.title}</h1>
        <StatusBadge post={post} t={t} />
      </div>
      {!closed && <Steps names={free ? t.stepsFree : t.steps} current={STEP[post.status][free ? 1 : 0]} />}

      <div className="mt-6 grid items-start gap-x-12 gap-y-10 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-10">
          {canPay(post) && (
            <section>
              <h2 className="head mb-4 text-[1.75rem]">{post.status === "published" ? t.extendTitle : t.payTitle}</h2>
              <PayForm
                locale={locale}
                postId={post.id}
                methods={methods}
                terms={prices.map((item) => ({ term: item.term, name: locale === "ru" ? item.nameRu : item.nameKk, amount: item.amount }))}
              />
            </section>
          )}
          {free && post.status === "published" && !live && (
            <form action={renewPostAction} className="bg-aspan p-6">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="number" value={post.number} />
              <p className="mb-4 text-lg">{t.renewNote}</p>
              <SubmitButton busy={t.sending}>{t.renew}</SubmitButton>
            </form>
          )}
          <section>
            <h2 className="head mb-4 text-[1.75rem]">{t.chat}</h2>
            <ol className="space-y-3">
              {messages.map((message) => {
                const own = message.sender === "reader";
                return (
                  <li key={message.id} className={`max-w-[34rem] rounded-xl px-4 py-3 ${own ? "ml-auto rounded-tr-sm bg-kok text-white" : message.sender === "editor" ? "rounded-tl-sm bg-[#fff1cc]" : "rounded-tl-sm bg-aspan"}`}>
                    <span className={`block text-sm font-semibold ${own ? "text-white/85" : "text-soft"}`}>{own ? t.you : message.sender === "editor" ? t.editor : t.moderator}, {formatMoment(message.createdAt, locale)}</span>
                    <span className="break-words whitespace-pre-line">{(locale === "ru" && message.textRu) || message.textKk}</span>
                  </li>
                );
              })}
            </ol>
            {!closed && <div className="mt-5"><ReplyForm locale={locale} number={post.number} canCall={post.status === "needs_author"} /></div>}
          </section>
          {orders.length > 0 && (
            <section>
              <h2 className="head mb-3 text-[1.75rem]">{t.bills}</h2>
              <ul className="divide-y divide-line border-y border-line">
                {orders.map((order) => {
                  const term = prices.find((item) => item.term === order.term);
                  return (
                    <li key={order.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
                      <span>
                        <b>{t.tenge(order.amount)}</b>, {locale === "ru" ? term?.nameRu : term?.nameKk}
                        <span className="block text-[0.9375rem] text-soft">{formatMoment(order.createdAt, locale)}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-x-5">
                        <span className="text-soft">{t.billStatus[order.status]}</span>
                        {order.status === "waiting" && canPay(post) && <Link href={`/${locale}/tolem/${order.id}`} className="inline-flex min-h-11 items-center font-semibold text-kok underline underline-offset-4">{t.resume}</Link>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4 bg-aspan p-6">
          {photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((photo) => (
                <li key={photo.id} className="relative aspect-square overflow-hidden rounded-sm"><Image src={photo.path} alt="" fill sizes="110px" className="object-cover" /></li>
              ))}
            </ul>
          )}
          {post.video && <video src={post.video} controls preload="metadata" playsInline className="w-full rounded-sm bg-ink" />}
          <p className="font-bold text-al">{postRubricName(post.rubric, locale)}</p>
          {price && <p className="head text-[1.5rem] text-jasyl">{price}</p>}
          <p className="break-words whitespace-pre-line">{post.text}</p>
          <p className="text-[0.9375rem] text-soft">
            {t.number(post.number)}
            {live && post.expiresAt && `, ${timeLeft(post.expiresAt, now, t)}`}
          </p>
          {post.publishedAt && (
            <dl className="flex gap-8 border-t border-aspan-deep pt-3">
              <div><dt className="text-[0.9375rem] text-soft">{t.statViews}</dt><dd className="head text-[1.625rem]">{post.views}</dd></div>
              <div><dt className="text-[0.9375rem] text-soft">{t.statPhone}</dt><dd className="head text-[1.625rem]">{post.phoneViews}</dd></div>
            </dl>
          )}
          {post.rejectReason && <p className="break-words"><b>{t.reason}:</b> {post.rejectReason}</p>}
          {!closed && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-aspan-deep pt-4">
              {live && <Link href={`/${locale}/jazbalar/${post.number}`} className="button">{t.open}</Link>}
              <Link href={`/${locale}/kabinet/${post.number}/tuzetu`} className="button button-quiet">{t.edit}</Link>
              <RemoveButton locale={locale} number={post.number} />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
