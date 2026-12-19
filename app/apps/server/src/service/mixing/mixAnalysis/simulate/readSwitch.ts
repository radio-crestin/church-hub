import type { ChannelRead } from './types'

/** A switch parameter: on only when the console says so. */
export function readSwitch(read: ChannelRead, path: string): boolean {
  return read(path) === true
}
