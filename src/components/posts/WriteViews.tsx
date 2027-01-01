import { getPostText } from "@/i18n/posts";
import { formatPhone } from "@/lib/phone";
import { isLive } from "@/lib/post-flow";
import type { PostRubric } from "@/lib/post-rubrics";
import type { Locale } from "@/lib/time";
import type { Post, PostPhoto, Reader } from "@/server/db/schema-posts";
import { LoginForm } from "./account";
import { PostForm } from "./PostForm";
import { Steps } from "./Steps";

const TITLE = "head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]";

/** Вход в кабинет по номеру телефона. */
export function LoginView({ locale, next }: { locale: Locale; next: string }) {
  const t = getPostText(locale);
  return (
    <>
      <h1 className={TITLE}>{t.loginTitle}</h1>
      <p className="mt-2 mb-7 max-w-[52ch] text-lg text-soft">{t.loginLead}</p>
      <LoginForm locale={locale} next={next} />
    </>
  );
}

/** Новое объявление. Кто ещё не вошёл, сначала подтверждает телефон. */
export function NewPostView({ reader, rubric, locale }: { reader: Pick<Reader, "name" | "phone"> | null; rubric: PostRubric; locale: Locale }) {
  const t = getPostText(locale);
  return (
    <>
      <h1 className={TITLE}>{t.formTitle}</h1>
      <Steps names={rubric.free ? t.stepsFree : t.steps} current={0} />
      {reader ? (
        <PostForm
          locale={locale}
          initial={{ number: null, live: false, rubric: rubric.slug, title: "", text: "", priceKind: "fixed", price: "", place: "", sourceUrl: "", contactName: reader.name ?? "", contactPhone: formatPhone(reader.phone), photos: [], video: null }}
        />
      ) : (
        <section>
          <h2 className="head text-[1.625rem]">{t.loginTitle}</h2>
          <p className="mt-1 mb-5 max-w-[52ch] text-lg text-soft">{t.loginLead}</p>
          <LoginForm locale={locale} next={`/${locale}/jazba-beru?aidar=${rubric.slug}`} />
        </section>
      )}
    </>
  );
}

export function EditPostView({ post, photos, reader, locale }: { post: Post; photos: PostPhoto[]; reader: Pick<Reader, "phone">; locale: Locale }) {
  return (
    <>
      <h1 className={`${TITLE} mb-7`}>{getPostText(locale).editTitle}</h1>
      <PostForm
        locale={locale}
        initial={{
          number: post.number,
          live: isLive(post),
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
