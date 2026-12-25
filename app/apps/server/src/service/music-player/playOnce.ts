import { type PlayedPart, passesOf, type TunePass } from '../verse-timing'

/**
 * Ends a tune that repeats until its song's last verse after the pass it is
 * at, when it is to play once. The audio always has all its repeats, so the
 * switch works while it plays, without a gap.
 */
let passes: TunePass[] = []
let lastPass: TunePass | null = null
let timer: ReturnType<typeof setTimeout> | null = null

/** What the player has loaded: the parts of a MIDI file, none for others. */
export function setPlayedParts(parts: readonly PlayedPart[]): void {
  passes = passesOf(parts)
  lastPass = null
}

/** From `seconds` on, the tune ends with this pass, or plays to the end. */
export function aimAtPassEnd(repeats: boolean, seconds: number): void {
  lastPass = repeats
    ? null
    : (passes.find((pass) => pass.stopsAt > seconds) ?? null)
}

/** The pass the music ends with; null when it plays to its own end. */
export function getLastPass(): TunePass | null {
  return lastPass
}

/** Waits for the pass's end, `seconds` being where the playing music is. */
export function followPassEnd(seconds: number | null, onEnd: () => void): void {
  if (timer) clearTimeout(timer)
  timer = null
  if (seconds === null || !lastPass) return
  timer = setTimeout(onEnd, Math.max(0, (lastPass.stopsAt - seconds) * 1000))
}
