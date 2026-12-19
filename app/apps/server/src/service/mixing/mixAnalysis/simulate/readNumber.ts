import type { ChannelRead } from './types'

/** A number parameter (an enum like a ratio's '4.0' too), or `fallback` when the console didn't say. */
export function readNumber(
  read: ChannelRead,
  path: string,
  fallback = 0,
): number {
  const value = Number(read(path))
  return read(path) === undefined || !Number.isFinite(value) ? fallback : value
}
