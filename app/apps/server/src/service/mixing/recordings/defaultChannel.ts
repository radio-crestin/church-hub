/**
 * The channel a track plays into by default: the first channel that took what it recorded; else the channel with the
 * socket's number (a guess), the aux in pair into 17-18, or the track's own number.
 */
export function defaultChannel(track: {
  usb: number
  input: string
  channels: number[]
}): number {
  if (track.channels.length) return track.channels[0] as number
  const numbered = /^(?:In|Ch) (\d+)$/.exec(track.input)
  if (numbered) return Number(numbered[1])
  const aux = /^Aux (?:in |return )?([LR])$/.exec(track.input)
  if (aux) return aux[1] === 'L' ? 17 : 18
  return track.usb
}
