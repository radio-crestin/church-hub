import type { RingOutInto, RingOutRaise } from './types'

/** The `mixing` key naming what a run raises: the mic's send, its fader (into the main) or the mix's fader. */
export function raiseLabelKey(raise: RingOutRaise, into: RingOutInto): string {
  if (raise === 'output') return 'rooms.ringout.raise.output'
  return into.kind === 'main'
    ? 'rooms.ringout.raise.channel'
    : 'rooms.ringout.raise.send'
}
