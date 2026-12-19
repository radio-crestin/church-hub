import type { ChannelRead } from './types'

/** Whether a gate or compressor listens to another channel or bus (X32: key source 0 is its own; X Air: SELF). */
export function isKeyed(read: ChannelRead, stage: 'gate' | 'dyn'): boolean {
  const source = read(`${stage}/keysrc`)
  return source !== undefined && source !== 0 && source !== 'SELF'
}
