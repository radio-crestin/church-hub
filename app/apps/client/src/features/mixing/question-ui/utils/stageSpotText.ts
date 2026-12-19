import type { TFunction } from 'i18next'

import { formatQuantity } from './formatQuantity'

/** A spot on the stage in words, to 0.1 m: "2.4 m from the left, 1.1 m from the front edge". */
export function stageSpotText(
  spot: { x: number; y: number },
  t: TFunction,
  language: string,
): string {
  return t('stage.spot', {
    x: formatQuantity(spot.x, 'm', language),
    y: formatQuantity(spot.y, 'm', language),
  })
}
