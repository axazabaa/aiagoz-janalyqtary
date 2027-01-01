import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeSamplesAction } from "@/app/(desk)/redaksia/post-actions";
import { DeskSearch } from "@/components/desk/DeskSearch";
import { Submit } from "@/components/desk/fields";
import { PAGER } from "@/components/desk/labels";
import { Saved } from "@/components/desk/Saved";
import { Pager, pageFrom } from "@/components/news/Pager";
import { StatusBadge } from "@/components/posts/StatusBadge";
import { getPostText } from "@/i18n/posts";
import { postRubricName } from "@/lib/post-rubrics";
import { formatMoment } from "@/lib/time";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { DESK_PAGE, listPostsForDesk } from "@/server/posts/posts";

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
  const { kui, saqtaldy, q, bet } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 60) : "";
  // Ищут обычно что-то конкретное, поэтому поиск без вкладки смотрит все объявления.
  const view = TABS.find((tab) => tab.value === kui)?.value ?? (query ? "all" : "review");
  const page = pageFrom(bet);
  const found = await listPostsForDesk(user, view, { query, page });
  const rows = found.slice(0, DESK_PAGE);
  const t = getPostText("kk");
  const samples = rows.some(({ post }) => post.isSample);
  return (
    <>
      <Saved code={saqtaldy} />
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
      <DeskSearch query={query} hidden={{ kui: view === "review" ? undefined : view }} placeholder="Нөмірі, тақырыбы, аты не телефоны" />
      {rows.length === 0 ? (
        <p className="mt-8 text-lg">{query ? "Ештеңе табылмады." : view === "review" ? "Қарайтын жазба жоқ." : "Мұнда әзірге жазба жоқ."}</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {rows.map(({ post, photo, reports }) => (
            <li key={post.id}>
              <Link href={`/redaksia/jazbalar/${post.number}`} className="story grid grid-cols-[4rem_1fr] items-center gap-4 px-4 py-3 hover:bg-aspan sm:grid-cols-[4rem_1fr_auto] sm:px-5">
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
      <Pager page={page} hasNext={found.length > DESK_PAGE} path="/redaksia/jazbalar" query={{ kui: view, q: query }} labels={PAGER} />
    </>
  );
}
