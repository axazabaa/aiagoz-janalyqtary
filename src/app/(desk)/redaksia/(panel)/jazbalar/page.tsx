import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeSamplesAction } from "@/app/(desk)/redaksia/post-actions";
import { Submit } from "@/components/desk/fields";
import { Saved } from "@/components/desk/Saved";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { getPostText } from "@/i18n/posts";
import { postRubricName } from "@/lib/post-rubrics";
import { dayOf, formatDay } from "@/lib/time";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { listPostsForDesk } from "@/server/posts/posts";

export const metadata: Metadata = { title: "Жазбалар" };

const TABS = [
  { value: "review", label: "Қарау керек" },
  { value: "live", label: "Сайтта" },
  { value: "all", label: "Бәрі" },
] as const;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function DeskPostsPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const { kui, saqtaldy } = await searchParams;
  const view = TABS.find((tab) => tab.value === kui)?.value ?? "review";
  const rows = await listPostsForDesk(user, view);
  const t = getPostText("kk");
  const samples = rows.some(({ post }) => post.isSample);
  return (
    <>
      <Saved show={saqtaldy === "1"} />
      <h1 className="head text-[2.25rem]">Оқырман жазбалары</h1>
      <nav aria-label="Күйі бойынша" className="mt-5 flex flex-wrap items-center gap-2">
        {TABS.map((tab) => (
          <Link key={tab.value} href={`/redaksia/jazbalar?kui=${tab.value}`} aria-current={tab.value === view ? "page" : undefined} className="flex min-h-11 items-center rounded-full bg-white px-4 font-semibold ring-1 ring-line ring-inset hover:bg-aspan aria-[current=page]:bg-kok aria-[current=page]:text-white">
            {tab.label}
          </Link>
        ))}
        {samples && (
          <form action={removeSamplesAction} className="ml-auto">
            <Submit className="min-h-11 font-semibold text-al underline underline-offset-4">Үлгі жазбаларды өшіру</Submit>
          </form>
        )}
      </nav>
      {rows.length === 0 ? (
        <p className="mt-8 text-lg">{view === "review" ? "Қарайтын жазба жоқ." : "Мұнда әзірге жазба жоқ."}</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {rows.map(({ post, photo, reports }) => (
            <li key={post.id}>
              <Link href={`/redaksia/jazbalar/${post.number}`} className="story grid grid-cols-[4rem_1fr] items-center gap-4 px-4 py-3 hover:bg-aspan sm:grid-cols-[4rem_1fr_auto] sm:px-5">
                <span className="relative block aspect-square overflow-hidden rounded bg-aspan">{photo && <Image src={photo} alt="" fill sizes="64px" className="object-cover" />}</span>
                <span>
                  <span className="story-title text-lg font-bold">{post.title}</span>
                  <span className="block text-[0.9375rem] text-soft">
                    № {post.number}, {postRubricName(post.rubric, "kk")}, {post.contactName}, {formatDay(dayOf(post.updatedAt), "kk")}
                    {post.isSample && ", үлгі"}
                  </span>
                </span>
                <span className="col-start-2 flex gap-2 sm:col-start-3">
                  {reports > 0 && <span className="rounded bg-al px-2.5 py-1 text-[0.9375rem] font-semibold text-white">Шағым: {reports}</span>}
                  <StatusBadge post={post} t={t} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}