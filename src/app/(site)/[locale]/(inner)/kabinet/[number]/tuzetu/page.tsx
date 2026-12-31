import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PostForm } from "@/components/posts/PostForm";
import { getPostText } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import { isLocale } from "@/lib/time";
import { getMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";

export const metadata: Metadata = { robots: { index: false } };

export default async function EditPostPage({ params }: { params: Promise<{ locale: string; number: string }> }) {
  const { locale, number } = await params;
  if (!isLocale(locale) || !/^\d{1,9}$/.test(number)) notFound();
  const reader = await requireReader(locale, `/${locale}/kabinet/${number}/tuzetu`);
  const mine = await getMine(reader, Number(number));
  if (!mine) notFound();
  const { post, photos } = mine;
  if (post.status === "rejected" || post.status === "removed") redirect(`/${locale}/kabinet/${number}`);
  return (
    <>
      <h1 className="head mb-7 text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{getPostText(locale).editTitle}</h1>
      <PostForm
        locale={locale}
        initial={{
          number: post.number,
          rubric: post.rubric,
          title: post.title,
          text: post.text,
          priceKind: post.priceNote ?? "fixed",
          price: post.price === null ? "" : String(post.price),
          place: post.place ?? "",
          sourceUrl: post.sourceUrl ?? "",
          contactName: post.contactName,
          contactPhone: formatPhone(post.contactPhone ?? reader.phone),
          photos: photos.map((photo) => photo.path),
          video: post.video,
        }}
      />
    </>
  );
}