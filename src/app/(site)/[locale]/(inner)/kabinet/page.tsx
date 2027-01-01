import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signOutReaderAction } from "@/app/(site)/[locale]/actions";
import { ForgetMe } from "@/components/posts/account";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { getPostText, timeLeft } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import { postRubricName } from "@/lib/post-rubrics";
import { isLocale } from "@/lib/time";
import { isLive } from "@/server/posts/flow";
import { listMine } from "@/server/posts/posts";
import { requireReader } from "@/server/reader/session";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getPostText(locale).myPosts : undefined, robots: { index: false } };
}

export default async function CabinetPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const reader = await requireReader(locale, `/${locale}/kabinet`);
  const t = getPostText(locale);
  const rows = await listMine(reader);
  const now = new Date();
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
              <Link href={`/${locale}/kabinet/${post.number}`} className="story grid grid-cols-[4.5rem_1fr] items-center gap-4 py-4 sm:grid-cols-[6rem_1fr_auto]">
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
