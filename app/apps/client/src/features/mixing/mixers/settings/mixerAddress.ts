import type { ConsoleAddress } from '../../types'

/** A mixer's address, one text to compare it by. */
export function mixerAddress({
  host,
  port,
}: Pick<ConsoleAddress, 'host' | 'port'>): string {
  return `${host}:${port}`
}
