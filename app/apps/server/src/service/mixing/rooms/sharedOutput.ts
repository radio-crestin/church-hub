import type { MixerOutputRef, Room } from './types'

const sameOutput = (a: MixerOutputRef, b: MixerOutputRef) =>
  a.kind === b.kind &&
  (a.number ?? 0) === (b.number ?? 0) &&
  (a.deviceId ?? '') === (b.deviceId ?? '')

/**
 * When other speakers share this speaker's mix: a note that they get one test
 * signal and one EQ and level, so they are measured and tuned together.
 */
export function sharedOutput(room: Room, speakerId: string): string | null {
  const speaker = room.speakers.find((s) => s.id === speakerId)
  const output = speaker?.output
  if (!output) return null
  const others = room.speakers.filter(
    (s) => s.id !== speakerId && s.output && sameOutput(s.output, output),
  )
  if (others.length === 0) return null
  const mix = `${output.kind}${output.number ? ` ${output.number}` : ''}`
  return `${mix} also drives ${others.map((s) => s.name).join(', ')}: they get one test signal and one EQ and level; give them separate outputs to tune them separately.`
}
