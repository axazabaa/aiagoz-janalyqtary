import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { claimPaidAction, testPayAction } from "@/app/(site)/[locale]/actions";
import { PayWatcher } from "@/components/posts/account";
import { SubmitButton } from "@/components/posts/bits";
import { QrCode } from "@/components/posts/QrCode";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { getMyOrder, refreshOrder } from "@/server/payments/orders";
import { isLive } from "@/server/posts/flow";
import { getMine, listMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";
import { listPrices } from "@/server/settings";

export const metadata: Metadata = { robots: { index: false } };

export default async function PaymentPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const reader = await requireReader(locale, `/${locale}/tolem/${id}`);
  const found = await getMyOrder(reader, id);
  if (!found) notFound();
  const order = await refreshOrder(found);
  const number = (await listMine(reader)).find((row) => row.post.id === order.postId)?.post.number;
  const mine = number ? await getMine(reader, number) : null;
  if (!mine) notFound();
  const { post } = mine;
  const t = getPostText(locale);
  const term = (await listPrices()).find((price) => price.term === order.term);
  const open = order.status === "waiting";
  const Hidden = () => (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={order.id} /></>);

  return (
    <>
      <Link href={`/${locale}/kabinet/${post.number}`} className="font-semibold text-kok underline underline-offset-4">{t.number(post.number)}, {post.title}</Link>
      <h1 className="head mt-3 text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">
        {order.status === "paid" ? t.paid : order.status === "expired" ? t.expired : t.orderTitle}
      </h1>
      <p className="mt-1 text-xl"><b>{t.tenge(order.amount)}</b>, {locale === "ru" ? term?.nameRu : term?.nameKk}</p>

      {open && order.method === "halyk" && order.qr && (
        <div className="mt-7 grid max-w-3xl items-start gap-x-12 gap-y-6 bg-aspan p-6 sm:grid-cols-[18rem_1fr] sm:p-8">
          <QrCode value={order.qr} label={t.scan} />
          <div className="space-y-5">
            <div>
              <h2 className="head text-[1.625rem]">{t.scan}</h2>
              <p className="mt-1">{t.scanNote}</p>
            </div>
            <div>
              <p className="mb-2 text-[0.9375rem] text-soft">{t.onPhone}</p>
              <ul className="flex flex-wrap gap-2.5">
                {order.links.map((link) => (
                  <li key={link.url}><a href={link.url} rel="noopener noreferrer" className="button button-quiet bg-white!">{t.openApp(link.name)}</a></li>
                ))}
              </ul>
            </div>
            <PayWatcher id={order.id} status={order.status} expiresAt={order.expiresAt.getTime()} locale={locale} />
            {order.isTest && (
              <form action={testPayAction} className="border-t border-aspan-deep pt-4">
                <Hidden />
                <p className="mb-3 font-semibold">{t.testMode}</p>
                <SubmitButton>{t.testPay}</SubmitButton>
              </form>
            )}
          </div>
        </div>
      )}

      {open && order.method === "kaspi" && order.qr && (
        <div className="mt-7 grid max-w-3xl items-start gap-x-12 gap-y-6 bg-aspan p-6 sm:grid-cols-[18rem_1fr] sm:p-8">
          <QrCode value={order.qr} label="Kaspi" />
          <div>
            <ol className="list-decimal space-y-2 pl-5 text-lg marker:font-bold marker:text-al">
              {t.kaspiSteps(t.tenge(order.amount), post.number).map((step) => <li key={step}>{step}</li>)}
            </ol>
            <a href={order.qr} target="_blank" rel="noopener noreferrer" className="button button-quiet mt-5 bg-white!">{t.openApp("Kaspi")}</a>
            <form action={claimPaidAction} className="mt-3"><Hidden /><SubmitButton>{t.iPaid}</SubmitButton></form>
          </div>
        </div>
      )}

      {!open && (
        <div role="status" className="mt-6 max-w-2xl space-y-5 bg-aspan p-6 text-lg">
          <p>
            {order.status === "paid" && (isLive(post) ? t.paidText : t.paidWait)}
            {order.status === "claimed" && t.claimed}
            {order.status === "expired" && t.expiredText}
            {order.status === "refund_due" && t.refundDue}
            {order.status === "refunded" && t.refunded}
            {order.status === "cancelled" && t.cancelled}
          </p>
          <p className="flex flex-wrap gap-3">
            {isLive(post) && <Link href={`/${locale}/jazbalar/${post.number}`} className="button">{t.toPost}</Link>}
            {order.status === "expired" && <Link href={`/${locale}/kabinet/${post.number}`} className="button">{t.newQr}</Link>}
            <Link href={`/${locale}/kabinet`} className="button button-quiet">{t.myPosts}</Link>
          </p>
        </div>
      )}
    </>
  );
}