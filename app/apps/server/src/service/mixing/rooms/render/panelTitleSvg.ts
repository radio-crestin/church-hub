import { OUTLINE } from './renderColors'
import type { Box } from './renderTypes'
import { svgText } from './svg'

/** A panel's title at its top left. */
export function panelTitleSvg(box: Box, text: string): string {
  return svgText(
    text,
    { x: box.x + 14, y: box.y + 24 },
    {
      'font-size': 16,
      'font-weight': 600,
      fill: OUTLINE,
    },
  )
}
