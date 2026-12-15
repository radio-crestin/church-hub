import type { MixParam } from '../types'

/** What a setting belongs to inside its section: an EQ band, a send, an effect, a DCA (`eq:1`, `send:5`); null when nothing. */
export interface SettingItem {
  kind: 'band' | 'send' | 'item'
  number: number
}

/** The numbered thing a setting is part of, for the rows' small headings: "Band 2", "Bus 5", "DCA 1". */
export function settingItem({ target, param }: MixParam): SettingItem | null {
  if (target.kind === 'send') return { kind: 'send', number: target.bus }
  const band = /^eq\/(\d+)\//.exec(param)
  if (band) return { kind: 'band', number: Number(band[1]) }
  const send = /^mix\/(\d+)\//.exec(param)
  if (send) return { kind: 'send', number: Number(send[1]) }
  if (target.kind !== 'console') return null
  const item = /^[a-z]+(?:\/[a-z]+)*\/(\d+)(?:\/|$)/i.exec(param)
  return item ? { kind: 'item', number: Number(item[1]) } : null
}
