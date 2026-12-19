import type { TFunction } from 'i18next'

import type { RoutingUser } from './fetchRoutingUsers'
import { planText } from '../../utils/planText'

/**
 * Who relies on an out or a USB send (its routing base, `/routing/usb/03`),
 * each once, in the person's language: "Monitor “Stage”", "Speaker “Left
 * main” (Main hall)".
 */
export function usedByLines(
  users: RoutingUser[] | undefined,
  base: string,
  t: TFunction,
): string[] {
  const lines = (users ?? [])
    .filter(
      (user) => user.address === base || user.address.startsWith(`${base}/`),
    )
    .map((user) =>
      user.speaker
        ? t('routingFx.routing.usedBySpeaker', user.speaker)
        : user.text
          ? planText(user.text, t)
          : '',
    )
    .filter(Boolean)
  return [...new Set(lines)]
}
