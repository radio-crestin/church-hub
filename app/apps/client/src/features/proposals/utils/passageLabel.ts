/** "Ioan 3:16" or "Ioan 3:16-18", within one chapter. */
export function passageLabel(
  bookName: string,
  chapter: number,
  startVerse: number,
  endVerse: number,
): string {
  const start = `${bookName} ${chapter}:${startVerse}`
  return endVerse > startVerse ? `${start}-${endVerse}` : start
}
