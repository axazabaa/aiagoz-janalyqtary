export type SeedArticle = {
  slug: string;
  rubric: string;
  /** Имя файла в seed-media/ без расширения. */
  cover?: string;
  coverFocus?: string;
  isLead?: boolean;
  isPinned?: boolean;
  author?: string;
  source?: string;
  titleKk: string;
  titleRu: string;
  leadKk: string;
  leadRu: string;
  captionKk?: string;
  captionRu?: string;
  sourceUrl?: string;
  /** Галерея под текстом: файлы из seed-media/. */
  photos?: { name: string; kk: string; ru: string; credit: string }[];
  bodyKk: string;
  bodyRu: string;
};
