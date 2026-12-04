/** First code point of a word: `Array.from` walks code points, so a letter outside the BMP is never split in half. */
const firstLetter = (word: string | undefined) => (word ? (Array.from(word)[0] ?? "") : "");

/** «Salma Bennani» gives «SB»: first letters of the first and last words. One word gives one letter, blank gives "". */
export const getInitials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = firstLetter(words[0]);
  const last = words.length > 1 ? firstLetter(words.at(-1)) : "";
  return `${first}${last}`.toUpperCase();
};
