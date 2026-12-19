import type { TFunction } from 'i18next'

/** Solo bus sources (`/config/solo/source`) with a name of their own. */
const SOLO_SOURCE_KEYS: Record<string, string> = {
  OFF: 'off',
  LR: 'lr',
  LRPFL: 'lrPfl',
  LRAFL: 'lrAfl',
  AUX: 'aux',
  U1718: 'usb',
}

/** What the phones play (`/config/solo/source`) in words: "Main LR, solo before fader", "Bus 1-2". */
export function soloSourceLabel(value: string, t: TFunction): string {
  const key = SOLO_SOURCE_KEYS[value]
  if (key) return t(`mixing:routingFx.preferences.soloSource.${key}`)
  return value
    .replace(/^Bus(\d)(\d)$/, 'Bus $1-$2')
    .replace(/^Bus(\d)$/, 'Bus $1')
}
