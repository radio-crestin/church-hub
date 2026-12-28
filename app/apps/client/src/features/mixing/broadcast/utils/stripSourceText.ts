import type { TFunction } from 'i18next'

import { sourceText } from './sourceText'
import type { Strip } from '../types'

/** The input under a strip's name, where there is room for a word or two: "Input 3" of a card with several in the mixer. */
export function stripSourceText(
  channel: Strip,
  channels: Strip[],
  t: TFunction,
): string {
  const { device, source } = channel
  const isOneOfSeveral =
    device !== undefined &&
    channels.filter((other) => other.device?.id === device.id).length > 1
  return isOneOfSeveral
    ? t('mixing:virtual.inputs.nth', { number: source })
    : sourceText(channel, channels, t)
}
