import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { IssueForm } from "@/components/desk/IssueForm";
import { Saved } from "@/components/desk/Saved";
import { formatDay, localNow } from "@/lib/time";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { listIssuesForDesk } from "@/server/issues";

export const metadata: Metadata = { title: "Газет нөмірлері" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function IssuesPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const { nomir, saqtaldy } = await searchParams;
  const issues = await listIssuesForDesk(user);

  if (nomir) {
    const issue = issues.find((item) => String(item.id) === nomir) ?? null;
    if (!issue && nomir !== "jana") notFound();
    const last = issues[0];
    const today = localNow(new Date()).date;
    // С нового года счёт внутри года начинается заново, сквозной номер идёт дальше.
    const sameYear = last?.publishedOn.slice(0, 4) === today.slice(0, 4);
    return (
      <>
        <Link href="/redaksia/nomirler" className="font-semibold text-kok underline underline-offset-4">Нөмірлерге қайту</Link>
        <h1 className="head mt-3 mb-6 text-[2.25rem]">{issue ? `№ ${issue.number} (${issue.totalNumber})` : "Жаңа нөмір"}</h1>
        <IssueForm issue={issue} next={{ number: sameYear ? (last?.number ?? 0) + 1 : 1, totalNumber: (last?.totalNumber ?? 0) + 1, publishedOn: today }} />
      </>
    );
  }

  return (
    <>
      <Saved code={saqtaldy} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="head text-[2.25rem]">Газет нөмірлері</h1>
        <Link href="/redaksia/nomirler?nomir=jana" className="button">Нөмір қосу</Link>
      </div>
      <p className="mt-3 max-w-[70ch] text-soft">Нөмірді қосқан соң мақала жазғанда соны таңдайсыз. Оқырман нөмірдің бетінен барлық мақаласын бірден көреді.</p>
      <ul className="mt-5 divide-y divide-line bg-white">
        {issues.map((issue) => (
          <li key={issue.id}>
            <Link href={`/redaksia/nomirler?nomir=${issue.id}`} className="story grid grid-cols-[3.5rem_1fr_auto] items-center gap-4 px-4 py-3 hover:bg-aspan sm:px-5">
              <span className="relative block aspect-[5/7] overflow-hidden bg-aspan">{issue.cover && <Image src={issue.cover} alt="" fill sizes="56px" className="object-cover object-top" />}</span>
              <span>
                <span className="story-title text-lg font-bold">№ {issue.number} ({issue.totalNumber})</span>
                <span className="block text-[0.9375rem] text-soft">{formatDay(issue.publishedOn, "kk", true)}</span>
              </span>
              <span className="text-[0.9375rem] font-semibold text-soft">{issue.articles} мақала</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
