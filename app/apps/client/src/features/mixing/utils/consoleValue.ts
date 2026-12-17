import type { LayerValue, MixState } from '../types'

/** What the console has now for a strip's mute or fader; null for a send (not in the strips) or an unknown strip. */
export function consoleValue(
  { target, param }: LayerValue,
  mix: MixState | undefined,
): boolean | number | null {
  if (
    !mix ||
    !(
      target.kind === 'main' ||
      target.kind === 'channel' ||
      target.kind === 'bus'
    )
  ) {
    return null
  }
  const strip =
    target.kind === 'main'
      ? mix.main
      : (target.kind === 'channel' ? mix.channels : mix.buses).find(
          (candidate) => candidate.number === target.number,
        )
  if (!strip) return null
  return param === 'on' ? strip.on : Math.round(strip.level * 10) / 10
}
