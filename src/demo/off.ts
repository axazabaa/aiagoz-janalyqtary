/*
 * Пустышки для обычной сборки. next.config.ts ставит этот файл вместо всей папки demo,
 * поэтому посетитель рабочего сайта показательный код не скачивает.
 */

const none = () => null;

export {
  none as CabinetDemo,
  none as DemoBar,
  none as DeskLettersDemo,
  none as DeskOrdersDemo,
  none as DeskPostsDemo,
  none as DeskSampleDemo,
  none as DirectoryDemo,
  none as FeedDemo,
  none as LatestDemo,
  none as LetterDemo,
  none as NavDemo,
  none as NewPostDemo,
  none as PlacesDemo,
  none as PrayerDemo,
  none as SearchDemo,
  none as TodayDemo,
};
export const WAIT = "";
export const DEMO_POST_TEXT = { kk: {}, ru: {} };
export const searchIndex = async () => [];
