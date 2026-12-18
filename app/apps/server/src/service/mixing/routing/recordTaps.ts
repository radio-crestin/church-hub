import type { RecordSource } from './types'

/** The X Air tap each source records at: IN the channel's input (as raw as the socket, after the patch), AIN the socket. */
export const RECORD_TAPS: Record<RecordSource, string> = {
  channels: 'IN',
  sockets: 'AIN',
}
