import type { TFunction } from 'i18next'

import type { Strip } from '../types'

/** The input a channel takes, in words: "USB 3" on the console's card, else this computer's sound input ("Line in 2"). */
export function sourceText(
  { device, source }: Pick<Strip, 'device' | 'source'>,
  channels: Strip[],
  t: TFunction,
): string {
  if (!device) return t('mixing:broadcast.strip.source', { input: source })
  const isOnly =
    channels.filter((channel) => channel.device?.id === device.id).length < 2
  return isOnly && source === 1 ? device.name : `${device.name} ${source}`
}
