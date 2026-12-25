const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)

/**
 * The slides a file may play, from its beginning to its end: the song's first
 * ones, from its first verse when it opens with the refrain, or fewer verses
 * than come before the refrain, then the refrain.
 */
export function playedOnce(refrains: readonly boolean[]): number[][] {
  const count = refrains.length
  const options = range(1, count + 1).map((end) => range(0, end))
  const verse = refrains.indexOf(false)
  if (verse === -1) return options
  if (verse > 0) {
    options.push(...range(verse + 1, count).map((end) => range(verse, end)))
  }
  const refrain = refrains.indexOf(true, verse)
  if (refrain === -1) return options
  const after = refrains.indexOf(false, refrain)
  const refrainSlides = range(refrain, after === -1 ? count : after)
  for (const end of range(verse + 1, refrain)) {
    options.push([...range(verse, end), ...refrainSlides])
  }
  return options
}
