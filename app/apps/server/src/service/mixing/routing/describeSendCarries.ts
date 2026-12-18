import type { ChannelNames, SendCarries } from './types'

const TAP_NAMES: Record<string, string> = {
  IN: 'input',
  PREEQ: 'pre-EQ',
  POSTEQ: 'post-EQ',
  PRE: 'pre-fader',
  POST: 'post-fader',
}

/** "Ch 11 'Pastor'" */
const namedChannel = (channel: number, names?: ChannelNames) =>
  names?.[channel] ? `Ch ${channel} '${names[channel]}'` : `Ch ${channel}`

function tapSuffix(tap: string): string {
  const [base, mute] = tap.split('+')
  const words = base ? TAP_NAMES[base] : undefined
  return words ? `, ${words}${mute ? ' (muted with it)' : ''}` : ''
}

/**
 * What a send carries in words, through the patch: `In 14 → Ch 11 'Pastor'`, `In 9 → Ch 1, Ch 14`,
 * `In 11 (no channel takes it)`, `Ch 11 'Pastor' (In 14), pre-EQ`, `Ch 6 (plays USB 10), input`, `Bus 3`.
 */
export function describeSendCarries(
  carries: SendCarries,
  names?: ChannelNames,
): string {
  const list = (channels: number[]) =>
    channels.map((c) => namedChannel(c, names)).join(', ')
  switch (carries.kind) {
    case 'unknown':
      return 'unknown'
    case 'mix':
      return carries.label
    case 'socket': {
      const socket = `In ${carries.input}`
      if (!carries.patchKnown) return socket
      return carries.channels.length
        ? `${socket} → ${list(carries.channels)}`
        : `${socket} (no channel takes it)`
    }
    case 'aux-socket': {
      const socket = `Aux in ${carries.side}`
      return carries.channels.length
        ? `${socket} → ${list(carries.channels)}`
        : socket
    }
    case 'aux-return':
      return `Aux return ${carries.side}${tapSuffix(carries.tap)}`
    case 'channel': {
      const from =
        carries.usbReturn !== undefined
          ? `plays USB ${carries.usbReturn}`
          : carries.input !== undefined
            ? `In ${carries.input}`
            : carries.aux
              ? `Aux in ${carries.aux}`
              : carries.off
                ? 'no input'
                : undefined
      return `${namedChannel(carries.channel, names)}${from ? ` (${from})` : ''}${tapSuffix(carries.tap)}`
    }
  }
}
