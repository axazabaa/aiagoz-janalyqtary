import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { PlaceForm } from "@/components/desk/PlaceForm";
import { Saved } from "@/components/desk/Saved";
import { canManageDirectory } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { listPlacesForDesk } from "@/server/directory";

export const metadata: Metadata = { title: "Анықтамалық" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PlacesPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!canManageDirectory(user)) notFound();
  const { oryn, saqtaldy } = await searchParams;
  const places = await listPlacesForDesk(user);

  if (oryn) {
    const place = places.find((item) => String(item.id) === oryn) ?? null;
    if (!place && oryn !== "jana") notFound();
    return (
      <>
        <Link href="/redaksia/anyqtamalyq" className="font-semibold text-kok underline underline-offset-4">Анықтамалыққа қайту</Link>
        <h1 className="head mt-3 mb-6 text-[2.25rem]">{place?.name ?? "Жаңа орын"}</h1>
        <PlaceForm place={place} />
      </>
    );
  }

  return (
    <>
      <Saved code={saqtaldy} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="head text-[2.25rem]">Анықтамалық</h1>
        <Link href="/redaksia/anyqtamalyq?oryn=jana" className="button">Орын қосу</Link>
      </div>
      <ul className="mt-5 divide-y divide-line bg-white">
        {places.map((place) => (
          <li key={place.id}>
            <Link href={`/redaksia/anyqtamalyq?oryn=${place.id}`} className="story flex flex-wrap items-baseline justify-between gap-x-6 px-4 py-3.5 hover:bg-aspan sm:px-5">
              <span>
                <span className="story-title text-lg font-bold">{place.name}</span>
                <span className="block text-[0.9375rem] text-soft">{place.addressKk}</span>
              </span>
              <span className="text-[0.9375rem] font-semibold text-soft">
                {place.kind === "mosque" ? "Мешіт" : (place.typeKk ?? "Тамақтану")}
                {!place.isActive && ", жасырын"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
