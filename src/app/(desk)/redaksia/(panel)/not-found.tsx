import Link from "@/components/Link";

/** Такой статьи или раздела нет, либо у сотрудника нет к ним доступа. */
export default function DeskNotFound() {
  return (
    <>
      <h1 className="head text-[2.25rem]">Мұндай бет жоқ</h1>
      <p className="mt-3 max-w-[60ch] text-lg">Сілтеме ескірген немесе бұл бөлімге сіздің рұқсатыңыз жоқ. Рөліңізді әкімші өзгерте алады.</p>
      <p className="mt-6"><Link href="/redaksia" className="button">Мақалаларға өту</Link></p>
    </>
  );
}
