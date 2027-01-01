import Image from "next/image";
import { claimPaidAction, renewPostAction, signOutReaderAction, testPayAction } from "@/app/(site)/[locale]/actions";
import Link from "@/components/Link";
import { Gallery } from "@/components/news/Gallery";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import type { PostCard } from "@/lib/post-card";
import { canPay, isFree, isLive } from "@/lib/post-flow";
import { postLinks } from "@/lib/post-links";
import { formatPrice, postRubricName } from "@/lib/post-rubrics";
import { dayOf, formatDay, formatMoment, type Locale } from "@/lib/time";
import type { Order, Post, PostMessage, PostPhoto, PostPrice } from "@/server/db/schema-posts";
import { ForgetMe, PayForm, PayWatcher, RemoveButton, ReplyForm } from "./account";
import { CountView, PhoneButton, ReportButton, SaveQr, ShareBar, SubmitButton } from "./bits";
import { PostGrid } from "./PostCard";
import { QrCode } from "./QrCode";
import { StatusBadge } from "./StatusBadge";
import { Steps } from "./Steps";

/* Вид страниц объявления. Данные приходят готовыми: на сайте из базы, в показательной версии из браузера. */

const BACK = "font-semibold text-kok underline underline-offset-4";

/* ---------- Объявление для всех ---------- */

export function PostView({ post, similar, locale, now }: { post: PostCard; similar: PostCard[]; locale: Locale; now: Date }) {
  const t = getPostText(locale);
  const d = getDictionary(locale);
  const price = formatPrice(post, locale);
  return (
    <>
      <CountView post={post.number} />
      <Link href={`/${locale}/jazbalar`} className={BACK}>{t.back}</Link>
      <article className="mt-5 grid items-start gap-x-12 gap-y-8 lg:grid-cols-[1fr_21rem]">
        <div className="min-w-0">
          <p>
            <Link href={`/${locale}/jazbalar?aidar=${post.rubric}`} className="font-serif text-[1.5rem] font-bold text-al italic hover:underline">{postRubricName(post.rubric, locale)}</Link>
          </p>
          <h1 className="head mt-1 mb-6 text-[clamp(2rem,1.3rem+2.8vw,3.125rem)] break-words">{post.title}</h1>
          <Gallery photos={post.photos.map((photo) => ({ ...photo, caption: post.title }))} labels={d.gallery} layout="lead" />
          {post.video && <video src={post.video} controls preload="metadata" playsInline className="mt-3 max-h-[36rem] w-full rounded-sm bg-ink" />}
          <div className="prose-news mt-6 max-w-[43rem] break-words">
            {post.text.split(/\n{2,}|\r\n\r\n/).map((paragraph, i) => (
              <p key={`${i}-${paragraph.slice(0, 12)}`} className="whitespace-pre-line">{paragraph}</p>
            ))}
          </div>
          {post.sourceUrl && (
            <p className="mt-5">{t.source}: <a href={post.sourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="font-semibold break-all text-kok underline underline-offset-4">{post.sourceUrl}</a></p>
          )}
          {post.photos.some((photo) => photo.credit) && <p className="mt-5 text-sm text-soft">{d.photo}: {[...new Set(post.photos.map((photo) => photo.credit).filter(Boolean))].join("; ")}</p>}
          <div className="mt-8"><ShareBar title={post.title} locale={locale} /></div>
        </div>
        <aside className="space-y-5 bg-aspan p-6 lg:sticky lg:top-20">
          {price && <p className="head text-[2rem] text-jasyl">{price}</p>}
          <div>
            <p className="text-lg font-bold">{post.contactName}</p>
            {post.place && <p>{post.place}</p>}
          </div>
          {post.hasPhone ? <PhoneButton number={post.number} title={post.title} locale={locale} /> : <p>{post.isSample ? t.sampleNote : t.noPhone}</p>}
          <p className="text-[0.9375rem]">{t.safety}</p>
          <dl className="space-y-0.5 border-t border-aspan-deep pt-4 text-[0.9375rem] text-soft">
            <div><dt className="sr-only">№</dt><dd>{t.number(post.number)}, {t.views(post.views)}</dd></div>
            <div><dt className="inline">{t.published}: </dt><dd className="inline">{formatDay(dayOf(post.publishedAt), locale)}</dd></div>
            {!post.isSample && <div><dt className="sr-only">{t.timeLeft}</dt><dd>{timeLeft(post.expiresAt, now, t)}</dd></div>}
          </dl>
          <ReportButton number={post.number} locale={locale} />
        </aside>
      </article>
      {similar.length > 0 && (
        <section className="mt-16">
          <h2 className="head mb-5 text-[1.875rem]">{t.similar}</h2>
          <PostGrid posts={similar} locale={locale} now={now} />
        </section>
      )}
    </>
  );
}

/* ---------- Кабинет ---------- */

export function CabinetView({ reader, rows, locale, now }: { reader: { name: string | null; phone: string }; rows: { post: Post; photo: string | null }[]; locale: Locale; now: Date }) {
  const t = getPostText(locale);
  const links = postLinks(locale);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{t.myPosts}</h1>
          <form action={signOutReaderAction} className="mt-1 flex flex-wrap items-center gap-4 text-soft">
            <input type="hidden" name="locale" value={locale} />
            <span>{reader.name ? `${reader.name}, ` : ""}{formatPhone(reader.phone)}</span>
            <button type="submit" className="min-h-11 font-semibold text-kok underline underline-offset-4">{t.signOut}</button>
          </form>
        </div>
        <Link href={`/${locale}/jazba-beru`} className="button text-lg">{t.submit}</Link>
      </div>
      {rows.length === 0 ? (
        <p className="mt-8 text-lg">{t.noPosts}</p>
      ) : (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {rows.map(({ post, photo }) => (
            <li key={post.id}>
              <Link href={links.mine(post.number)} className="story grid grid-cols-[4.5rem_1fr] items-center gap-4 py-4 sm:grid-cols-[6rem_1fr_auto]">
                <span className="relative block aspect-square overflow-hidden rounded-md bg-aspan">
                  {photo && <Image src={photo} alt="" fill sizes="96px" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="head story-title block text-[1.375rem] break-words">{post.title}</span>
                  <span className="block text-[0.9375rem] text-soft">
                    {t.number(post.number)}, {postRubricName(post.rubric, locale)}
                    {isLive(post, now) && post.expiresAt && `, ${timeLeft(post.expiresAt, now, t)}, ${t.views(post.views)}`}
                  </span>
                </span>
                <span className="col-start-2 sm:col-start-3"><StatusBadge post={post} t={t} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ForgetMe locale={locale} />
    </>
  );
}

/** Номер текущего шага: сначала для платного раздела, потом для бесплатного. */
const STEP = { needs_author: [1, 1], in_review: [1, 1], awaiting_payment: [2, 2], published: [3, 2], rejected: [1, 1], removed: [3, 2] } as const;

type Mine = {
  post: Post;
  photos: PostPhoto[];
  messages: PostMessage[];
  orders: Order[];
  prices: PostPrice[];
  methods: { halyk: boolean; kaspi: boolean; test: boolean };
  locale: Locale;
  now: Date;
};

export function MyPostView({ post, photos, messages, orders, prices, methods, locale, now }: Mine) {
  const t = getPostText(locale);
  const links = postLinks(locale);
  const live = isLive(post, now);
  const free = isFree(post.rubric);
  const closed = post.status === "rejected" || post.status === "removed";
  const price = formatPrice(post, locale);

  return (
    <>
      <Link href={links.cabinet} className={BACK}>{t.myPosts}</Link>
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
                        {order.status === "waiting" && canPay(post) && <Link href={links.order(order.id)} className="inline-flex min-h-11 items-center font-semibold text-kok underline underline-offset-4">{t.resume}</Link>}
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
              {live && <Link href={links.open(post.number)} className="button">{t.open}</Link>}
              <Link href={links.edit(post.number)} className="button button-quiet">{t.edit}</Link>
              <RemoveButton locale={locale} number={post.number} />
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

/* ---------- Оплата ---------- */

export function PaymentView({ order, post, term, locale }: { order: Order; post: Post; term?: PostPrice; locale: Locale }) {
  const t = getPostText(locale);
  const links = postLinks(locale);
  const open = order.status === "waiting";
  const kaspi = order.method === "kaspi";
  const late = order.status === "expired";
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={order.id} />
    </>
  );

  return (
    <>
      <Link href={links.mine(post.number)} className="font-semibold break-words text-kok underline underline-offset-4">{t.number(post.number)}, {post.title}</Link>
      <h1 className="head mt-3 text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">
        {order.status === "paid" ? t.paid : late ? (kaspi ? t.kaspiExpired : t.expired) : t.orderTitle}
      </h1>
      <p className="mt-1 text-xl"><b>{t.tenge(order.amount)}</b>, {locale === "ru" ? term?.nameRu : term?.nameKk}</p>

      {open && !kaspi && order.qr && (
        <div className="mt-7 grid max-w-3xl items-start gap-x-12 gap-y-6 bg-aspan p-6 sm:grid-cols-[18rem_1fr] sm:p-8">
          <div id="qr"><QrCode value={order.qr} label={t.scan} /></div>
          <div className="space-y-5">
            <div>
              <h2 className="head text-[1.625rem]">{t.scan}</h2>
              <p className="mt-1">{t.scanNote}</p>
            </div>
            {order.links.length > 0 && (
              <div>
                <p className="mb-2 text-[0.9375rem] text-soft">{t.onPhone}</p>
                <ul className="flex flex-wrap gap-2.5">
                  {order.links.map((link) => (
                    <li key={link.url}><a href={link.url} rel="noopener noreferrer" className="button button-quiet bg-white!">{t.openApp(link.name)}</a></li>
                  ))}
                </ul>
              </div>
            )}
            <SaveQr locale={locale} number={post.number} />
            <PayWatcher id={order.id} status={order.status} expiresAt={order.expiresAt.getTime()} locale={locale} />
            {order.isTest && (
              <form action={testPayAction} className="border-t border-aspan-deep pt-4">
                {hidden}
                <p className="mb-3 font-semibold">{t.testMode}</p>
                <SubmitButton>{t.testPay}</SubmitButton>
              </form>
            )}
          </div>
        </div>
      )}

      {open && kaspi && order.qr && (
        <div className="mt-7 grid max-w-3xl items-start gap-x-12 gap-y-6 bg-aspan p-6 sm:grid-cols-[18rem_1fr] sm:p-8">
          <QrCode value={order.qr} label="Kaspi" />
          <div>
            <ol className="list-decimal space-y-2 pl-5 text-lg marker:font-bold marker:text-al">
              {t.kaspiSteps(t.tenge(order.amount), post.number).map((step) => <li key={step}>{step}</li>)}
            </ol>
            {order.links.length > 0 && <a href={order.qr} target="_blank" rel="noopener noreferrer" className="button button-quiet mt-5 bg-white!">{t.openApp("Kaspi")}</a>}
            <form action={claimPaidAction} className="mt-3">{hidden}<SubmitButton>{t.iPaid}</SubmitButton></form>
          </div>
        </div>
      )}

      {!open && (
        <div role="status" className="mt-6 max-w-2xl space-y-5 bg-aspan p-6 text-lg">
          <p>
            {order.status === "paid" && (isLive(post) ? t.paidText : t.paidWait)}
            {order.status === "claimed" && t.claimed}
            {late && (kaspi ? t.kaspiExpiredText : t.expiredText)}
            {order.status === "refund_due" && t.refundDue}
            {order.status === "refunded" && t.refunded}
            {order.status === "cancelled" && t.cancelled}
          </p>
          <div className="flex flex-wrap gap-3">
            {isLive(post) && <Link href={links.open(post.number)} className="button">{t.toPost}</Link>}
            {late && <Link href={links.mine(post.number)} className="button">{kaspi ? t.newBill : t.newQr}</Link>}
            {late && kaspi && <form action={claimPaidAction}>{hidden}<SubmitButton className="button button-quiet">{t.iPaid}</SubmitButton></form>}
            <Link href={links.cabinet} className="button button-quiet">{t.myPosts}</Link>
          </div>
        </div>
      )}
    </>
  );
}
