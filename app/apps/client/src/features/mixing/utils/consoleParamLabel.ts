import type { TFunction } from 'i18next'

import { PREF_LABEL_KEYS } from '../routing-fx/preferences/prefLabelKeys'

/** The Preferences group a console preference sits in, by its address's start. */
const PREF_GROUPS: [string, string][] = [
  ['/config/linkcfg/', 'link'],
  ['/config/solo/', 'solo'],
  ['/config/amix', 'automix'],
  ['/-prefs/', 'console'],
]

/** Each routed out's name, by its OSC family. */
const OUT_NAMES: Record<string, string> = {
  aux: 'auxOut',
  p16: 'ultranetOut',
  usb: 'usbOut',
}

/**
 * A console-wide parameter (target console, `param` its OSC address) as the
 * operator reads it, in the words of the page that edits it: "Mute group 1",
 * "Aux 2 source", "USB 3 tap point", "Solo and phones: Mono",
 * "Ch 1-2 stereo link", "Ch 5 solo", "Inputs 1-8 source"; the address itself for one with no name yet.
 */
export function consoleParamLabel(address: string, t: TFunction): string {
  const mute = /^\/config\/mute\/(\d)$/.exec(address)
  if (mute) return t('mixing:mixer.muteGroups.button', { number: mute[1] })

  const link = /^\/config\/(ch|bus)link\/(\d+-\d+)$/.exec(address)
  if (link) return t(`mixing:param.console.${link[1]}link`, { pair: link[2] })

  const solo = /^\/-stat\/solosw\/(\d+)$/.exec(address)
  if (solo) {
    const channel = Number(solo[1])
    // The first 16 switches are channels on every console; what a later one solos depends on the model.
    return channel <= 16
      ? t('mixing:param.console.channelSolo', { channel })
      : t('mixing:param.console.solo')
  }

  const main = /^\/routing\/main\/0([12])$/.exec(address)
  if (main) {
    const name = t(
      `mixing:routingFx.routing.${main[1] === '1' ? 'mainOut' : 'phones'}`,
    )
    return t('mixing:routingFx.routing.sourceOf', { name })
  }

  const out = /^\/routing\/(aux|p16|usb)\/(\d+)(?:\/(src|pos))?$/.exec(address)
  if (out?.[1] && out[2]) {
    const name = t(`mixing:routingFx.routing.${OUT_NAMES[out[1]]}`, {
      n: Number(out[2]),
    })
    const what = out[3] === 'pos' ? 'tapOf' : 'sourceOf'
    return t(`mixing:routingFx.routing.${what}`, { name })
  }

  // An X32's routing blocks: what feeds inputs 1-8, what the card's outs 1-8 carry.
  const block = /^\/config\/routing\/(IN|CARD)\/(\d+-\d+)$/.exec(address)
  if (block) {
    const name = t(
      `mixing:routingFx.routing.${block[1] === 'IN' ? 'inputBlock' : 'cardBlock'}`,
      { block: block[2] },
    )
    return t('mixing:routingFx.routing.sourceOf', { name })
  }

  const pref = PREF_LABEL_KEYS[address]
  const group = PREF_GROUPS.find(([start]) => address.startsWith(start))
  if (pref && group) {
    const section = t(`mixing:routingFx.preferences.${group[1]}`)
    const name = t(`mixing:routingFx.preferences.${pref}`)
    return `${section}: ${name}`
  }
  return address
}
