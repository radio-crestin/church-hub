import type { TFunction } from 'i18next'

import type { ConsoleChoiceOption } from './ConsoleChoice'
import {
  mainOutSourceLabel,
  routingSourceLabel,
  tapLabel,
} from './routingSourceLabel'
import type { MixParamInfo, MixState } from '../../types'

/** The group a source index sits in, for the list: channels (or sockets), aux, FX, buses, FX sends, main, USB. */
function sourceGroup(index: number, socket: boolean): string {
  if (index <= 15) return socket ? 'inputs' : 'channels'
  if (index <= 17) return 'aux'
  if (index <= 25) return 'fx'
  if (index <= 31) return 'buses'
  if (index <= 35) return 'fxSends'
  if (index <= 37) return 'main'
  return 'usb'
}

/** The number of choices an int parameter has (its max + 1); 0 for anything else. */
function choiceCount(info: MixParamInfo): number {
  return info.type.kind === 'int' ? info.type.max + 1 : 0
}

/** An out's or USB send's sources in words, grouped, read through its tap. */
export function sourceOptions(
  info: MixParamInfo,
  tap: string | undefined,
  mix: MixState | undefined,
  t: TFunction,
): ConsoleChoiceOption[] {
  const socket = tap === 'AIN' || tap === 'AIN+M'
  return Array.from({ length: choiceCount(info) }, (_, index) => ({
    value: index,
    label: routingSourceLabel(index, tap, mix, t),
    group: t(`routingFx.routing.group.${sourceGroup(index, socket)}`),
  }))
}

/** The main and phones outs' sources. */
export function mainOutOptions(
  info: MixParamInfo,
  t: TFunction,
): ConsoleChoiceOption[] {
  return Array.from({ length: choiceCount(info) }, (_, index) => ({
    value: index,
    label: mainOutSourceLabel(index, t),
  }))
}

/** A tap's choices in words. */
export function tapOptions(
  info: MixParamInfo,
  t: TFunction,
): ConsoleChoiceOption[] {
  const values = info.type.kind === 'enum' ? info.type.values : []
  return values.map((tap) => ({ value: tap, label: tapLabel(tap, t) }))
}
