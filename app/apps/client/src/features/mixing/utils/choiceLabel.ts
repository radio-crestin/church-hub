import type { TFunction } from 'i18next'

import { consoleColorLabel } from './consoleColorLabel'
import { soloSourceLabel } from './soloSourceLabel'
import { wingModelName } from './wingModelNames'
import { fxTypeName, NO_EFFECT } from '../routing-fx/effects/fxTypes'

const WING_STRIPS: Record<string, string> = {
  CH: 'channel',
  AUX: 'auxin',
  BUS: 'bus',
  MAIN: 'extramain',
  MTX: 'matrix',
}

/** A source the console names by its socket, USB channel or strip ("In05", "U0102", "Ch03", "Bus2"), in words; null for any other. */
function sourceLabel(value: string, t: TFunction): string | null {
  const socket = /^In(\d{2})$/.exec(value)
  if (socket)
    return t('mixing:detail.setup.socket', { number: Number(socket[1]) })
  const usb = /^U(\d{2})(\d{2})?$/.exec(value)
  if (usb) {
    return usb[2]
      ? t('mixing:detail.setup.usbPair', {
          first: Number(usb[1]),
          second: Number(usb[2]),
        })
      : t('mixing:detail.setup.usb', { number: Number(usb[1]) })
  }
  const strip = /^(Ch|Bus)(\d{1,2})$/.exec(value)
  if (strip) {
    return t(`mixing:strip.${strip[1] === 'Ch' ? 'channel' : 'bus'}`, {
      number: Number(strip[2]),
    })
  }
  // A WING's: "CH.3", "MTX.2".
  const wing = /^(CH|AUX|BUS|MAIN|MTX)\.(\d{1,2})$/.exec(value)
  if (wing) {
    return t(`mixing:strip.${WING_STRIPS[wing[1] as string]}`, {
      number: Number(wing[2]),
    })
  }
  return null
}

/** A choice of an enum parameter as read: "4:1", "Low shelf", "12 dB/oct", "In 5", "USB 1–2", "Hall Reverb"; the console's own word when it has no name. */
export function choiceLabel(
  param: string,
  value: string,
  t: TFunction,
): string {
  const model = wingModelName(param, value)
  if (model) return model
  if (param === 'dyn/ratio') return `${Number(value)}:1`
  if (param === 'color') return consoleColorLabel(value, t)
  // Which kind of source a WING's channel or output takes.
  if (/\/(?:src|alt)?grp$/.test(param)) {
    return t(`mixing:detail.sourceGroup.${value}`, { defaultValue: value })
  }
  if (param.endsWith('filter/type')) {
    if (/^(?:OFF|LP12|HP12|BP|NOTCH)$/.test(value))
      return t(`mixing:detail.sidechain.type.${value}`)
    const cut = /^(LC|HC)(\d+)$/.exec(value)
    if (cut) {
      return t(
        `mixing:detail.sidechain.${cut[1] === 'LC' ? 'lowCut' : 'highCut'}`,
        { slope: cut[2] },
      )
    }
    return t('mixing:detail.sidechain.band', { q: value })
  }
  if (param === '/config/solo/source') return soloSourceLabel(value, t)
  // An effect slot's type (`/fx/N/type`), by the effect's name.
  if (param === 'type' || param.endsWith('/fxslot')) {
    if (value === NO_EFFECT) return t('mixing:routingFx.effects.noEffect')
  }
  if (param === 'type') return fxTypeName(value)
  if (param === 'config/insrc' && (value === 'L' || value === 'R')) {
    return t(`mixing:detail.setup.auxIn${value}`)
  }
  const source = sourceLabel(value, t)
  if (source) return source
  if (param === 'preamp/hpslope' || param === 'preamp/lpslope')
    return t('mixing:detail.slope', { value })
  if (param === 'eq/mode') {
    return t(`mixing:detail.eqMode.${value}`, { defaultValue: value })
  }
  if (!/^[A-Za-z]+\d?$/.test(value)) return value
  return t(`mixing:detail.choice.${value}`, { defaultValue: value })
}
