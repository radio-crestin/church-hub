import { pad2 } from '@church-hub/mixer-osc'

import type { RoutingKind } from '../../routing/types'
import { xairAddress } from '../../routing/xairAddresses'
import { xairStripLabel } from '../../routing/xairStripLabel'

/** X Air and X32 channel names hold 12 characters. */
export const NAME_LIMIT = 12

export const mixerLabel = (name: string) =>
  name.trim().slice(0, NAME_LIMIT).trim()

/** A slot's id from its name: "Vocal Plate" → "vocal-plate". */
export function slotIdFor(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'slot'
  )
}

/** A strip's name address: 1-32 the channels; on X Air 17 the aux return, 21-24 its FX returns. */
export function nameAddress(kind: RoutingKind, strip: number): string {
  return kind === 'xair' && strip > 16
    ? xairAddress.name(strip)
    : `/ch/${pad2(strip)}/config/name`
}

export function muteAddress(kind: RoutingKind, strip: number): string {
  return nameAddress(kind, strip).replace(/\/config\/name$/, '/mix/on')
}

export function channelLabel(kind: RoutingKind, strip: number): string {
  return kind === 'xair' ? xairStripLabel(strip) : `Ch ${strip}`
}

/** A name the person typed: not empty, not the console's default ("Ch 05"). */
export function userNamed(name: string | number | undefined): name is string {
  return (
    typeof name === 'string' &&
    name.trim() !== '' &&
    !/^(ch|channel)\s*0?\d{1,2}$/i.test(name.trim())
  )
}

export const capitalized = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1)
