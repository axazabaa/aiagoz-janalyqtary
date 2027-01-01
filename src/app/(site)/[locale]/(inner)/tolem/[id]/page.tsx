import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaymentView } from "@/components/posts/views";
import { getPostText } from "@/i18n/posts";
import { isUuid } from "@/lib/ids";
import { isLocale } from "@/lib/time";
import { getMyOrder, refreshOrder } from "@/server/payments/orders";
import { getMyPostById } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";
import { listPrices } from "@/server/settings";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getPostText(locale).orderTitle : undefined, robots: { index: false } };
}

export default async function PaymentPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !isUuid(id)) notFound();
  const reader = await requireReader(locale, `/${locale}/tolem/${id}`);
  const found = await getMyOrder(reader, id);
  if (!found) notFound();
  const order = await refreshOrder(found);
  const [post, prices] = await Promise.all([getMyPostById(reader, order.postId), listPrices()]);
  if (!post) notFound();
  return <PaymentView order={order} post={post} term={prices.find((price) => price.term === order.term)} locale={locale} />;
}
