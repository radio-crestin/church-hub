import type { RecordSource } from '../types'

/** An X Air input to record: a channel (Ch 1-16, Aux L/R the aux return) or, recording sockets, In 1-16 and Aux in L/R. */
export function inputLabel(
  input: number,
  source: RecordSource = 'channels',
): string {
  const side = input === 17 ? 'L' : 'R'
  if (source === 'sockets')
    return input <= 16 ? `In ${input}` : `Aux in ${side}`
  return input <= 16 ? `Ch ${input}` : `Aux ${side}`
}
