import type { ChannelNames, SendCarries } from './sendCarries'

const TAP_NAMES: Record<string, string> = {
  IN: 'input',
  PREEQ: 'pre-EQ',
  POSTEQ: 'post-EQ',
  PRE: 'pre-fader',
  POST: 'post-fader',
}

function tapSuffix(tap: string): string {
  const [base = '', mute] = tap.split('+')
  const words = TAP_NAMES[base]
  return words ? `, ${words}${mute ? ' (muted with it)' : ''}` : ''
}

/** What a send carries in words: `In 14 → Ch 11 'Vox'`, `Ch 6 (plays USB 10), input`, `Bus 3`. */
export function describeSendCarries(
  carries: SendCarries,
  names?: ChannelNames,
): string {
  const named = (channel: number) =>
    names?.[channel] ? `Ch ${channel} '${names[channel]}'` : `Ch ${channel}`
  const taken = (channels: number[]) => channels.map(named).join(', ')
  switch (carries.kind) {
    case 'unknown':
      return 'unknown'
    case 'mix':
      return carries.label
    case 'socket': {
      const socket = `In ${carries.input}`
      if (!carries.patchKnown) return socket
      return carries.channels.length
        ? `${socket} → ${taken(carries.channels)}`
        : `${socket} (no channel takes it)`
    }
    case 'aux-socket': {
      const socket = `Aux in ${carries.side}`
      return carries.channels.length
        ? `${socket} → ${taken(carries.channels)}`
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
            : undefined
      return `${named(carries.channel)}${from ? ` (${from})` : ''}${tapSuffix(carries.tap)}`
    }
  }
}
