import type { MixState } from '../../types'

/**
 * The channels a lane can play into, "3 · Pastor": the console's channels
 * when one is connected, else those the recording knew (32 at most).
 */
export function channelOptions(
  mix: MixState | undefined,
  recorded: Record<string, string>,
  label: (number: number) => string,
): { value: number; label: string }[] {
  if (mix?.channels.length) {
    return mix.channels.map((strip) => ({
      value: strip.number,
      label: strip.name
        ? `${strip.number} · ${strip.name}`
        : label(strip.number),
    }))
  }
  const count = Math.max(32, ...Object.keys(recorded).map(Number))
  return Array.from({ length: count }, (_, i) => ({
    value: i + 1,
    label: recorded[i + 1] ? `${i + 1} · ${recorded[i + 1]}` : label(i + 1),
  }))
}
