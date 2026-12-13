// Reading statistics shared by the workspace, publish panel and reader.
export { wordCount } from "~/lib/derive";

export const WORDS_PER_PAGE = 275;
export const WORDS_PER_MINUTE = 230;

export const pagesFor = (words: number) => (words <= 0 ? 0 : Math.max(1, Math.ceil(words / WORDS_PER_PAGE)));

export function readingTime(words: number) {
  if (words <= 0) return "—";
  const min = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const fmt = (n: number) => n.toLocaleString("en-US");
