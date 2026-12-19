import type { TFunction } from 'i18next'

import { choiceLabel } from './choiceLabel'
import {
  mainOutSourceLabel,
  routingSourceLabel,
  tapLabel,
} from '../routing-fx/routing/routingSourceLabel'
import type { MixParamValue, MixState } from '../types'

/** A strip's DCA or mute groups (`grp/dca`, `grp/mute`, one bit each) as their numbers: "1, 3". */
function groupsText(bits: number, t: TFunction): string {
  const groups = [1, 2, 3, 4].filter((n) => bits & (1 << (n - 1)))
  return groups.length ? groups.join(', ') : t('mixing:changes.noGroups')
}

/**
 * A logged value of a console setting in the words of the page that edits
 * it: an out's source by name ("Bus 1 · Wedge 1", "Main L"), a tap point
 * ("Before EQ"), a strip's groups ("1, 3"), a strip's choice as its control
 * names it ("Red, inverted", "In 5"); undefined for any other value (an
 * effect's setting is said by its effect).
 * A source 0-15 is read as the channel: the log doesn't keep the tap that
 * would make it the socket.
 */
export function consoleValueText(
  param: string,
  value: MixParamValue | null,
  mix: MixState | undefined,
  t: TFunction,
): string | undefined {
  if (
    typeof value === 'number' &&
    (param === 'grp/dca' || param === 'grp/mute')
  ) {
    return groupsText(value, t)
  }
  if (
    typeof value === 'string' &&
    !param.startsWith('/') &&
    !/^par\/\d+$/.test(param)
  ) {
    return choiceLabel(param, value, t)
  }
  if (/^\/routing\/main\/0[12]$/.test(param) && typeof value === 'number') {
    return mainOutSourceLabel(value, t)
  }
  if (!/^\/routing\/(aux|p16|usb)\/\d+/.test(param)) return undefined
  if (param.endsWith('/pos') && typeof value === 'string') {
    return tapLabel(value, t)
  }
  if (typeof value === 'number') {
    return routingSourceLabel(value, undefined, mix, t)
  }
  return undefined
}
