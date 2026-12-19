import { getLevels } from '../tools/getLevels'

const EVERY_MS = 100

/** The console's own meter for a strip over `seconds`: its peak and average (dBFS), or null without meters. */
export async function stripLevelOver(
  strip: string,
  seconds: number,
): Promise<{ peakDbfs: number; averageDbfs: number } | null> {
  const seen: number[] = []
  const until = Date.now() + seconds * 1000
  while (Date.now() < until) {
    const level = (await getLevels()).levels[strip]
    if (level !== undefined) seen.push(level)
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS))
  }
  if (seen.length === 0) return null
  const average = seen.reduce((a, b) => a + b, 0) / seen.length
  return {
    peakDbfs: Math.max(...seen),
    averageDbfs: Math.round(average * 10) / 10,
  }
}
