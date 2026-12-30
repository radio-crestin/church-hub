/** A part aims for this at least: starting its server costs a few seconds. */
const LEAST_SECONDS = 30
const MOST_SECONDS = 240
/** Parts each lane still has ahead of it, so the lanes end together. */
const PARTS_AHEAD = 3

/**
 * What a run's parts aim for at least: less than LEAST_SECONDS where that
 * would leave some of its lanes without a part.
 */
export const leastPartSeconds = (total: number, lanes: number) =>
  Math.min(LEAST_SECONDS, total / lanes)

/**
 * Takes the next part of a full run off `queue` (spec files, the slowest
 * first): long parts at the start, shorter ones towards the end, so no lane
 * is left working alone. `least` is the run's leastPartSeconds.
 */
export function takePart(
  queue: string[],
  seconds: ReadonlyMap<string, number>,
  lanes: number,
  least = LEAST_SECONDS,
): string[] {
  const secondsOf = (file: string) => seconds.get(file) ?? 0
  const left = queue.reduce((sum, file) => sum + secondsOf(file), 0)
  const target = Math.min(
    MOST_SECONDS,
    Math.max(least, left / (lanes * PARTS_AHEAD)),
  )
  const part: string[] = []
  let total = 0
  while (queue.length > 0 && (part.length === 0 || total < target)) {
    const file = queue.shift() as string
    part.push(file)
    total += secondsOf(file)
  }
  return part
}
