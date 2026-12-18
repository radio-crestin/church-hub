import type { SendCarries } from './types'

/** What a send carries, short: "In 14", "Ch 6" (its socket unknown, or it plays a USB return), "Aux in L", "Main L". */
export function sendInputLabel(carries: SendCarries): string {
  switch (carries.kind) {
    case 'socket':
      return `In ${carries.input}`
    case 'aux-socket':
      return `Aux in ${carries.side}`
    case 'aux-return':
      return `Aux return ${carries.side}`
    case 'channel':
      return carries.input !== undefined && carries.usbReturn === undefined
        ? `In ${carries.input}`
        : `Ch ${carries.channel}`
    case 'mix':
      return carries.label
    case 'unknown':
      return 'unknown'
  }
}
