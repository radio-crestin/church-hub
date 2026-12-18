import { type PointerEvent, type RefObject, useState } from 'react'

import { dbOf, freqOf, xOf, yOf } from '../acoustics/chartScale'
import type { PeqBand } from '../acoustics/types'
import { svgPoint } from '../utils/svgPoint'

interface Drag {
  index: number
  start: { x: number; y: number }
  band: PeqBand
}

/**
 * Dragging an EQ point on the response chart: sideways for frequency, up and
 * down for gain, Shift for a quarter of the movement.
 */
export function useBandDrag(
  svgRef: RefObject<SVGSVGElement | null>,
  onChange: (index: number, band: PeqBand) => void,
) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const at = (event: PointerEvent) =>
    svgRef.current
      ? svgPoint(svgRef.current, event.clientX, event.clientY)
      : null

  return (index: number, band: PeqBand) => ({
    onPointerDown: (event: PointerEvent<SVGElement>) => {
      const start = at(event)
      if (!start) return
      event.currentTarget.setPointerCapture(event.pointerId)
      setDrag({ index, start, band })
    },
    onPointerMove: (event: PointerEvent<SVGElement>) => {
      const now = at(event)
      if (!drag || drag.index !== index || !now) return
      const scale = event.shiftKey ? 0.25 : 1
      const x = xOf(drag.band.freqHz) + (now.x - drag.start.x) * scale
      const y = yOf(drag.band.gainDb) + (now.y - drag.start.y) * scale
      onChange(index, {
        ...drag.band,
        freqHz: Math.round(freqOf(x)),
        gainDb: Math.round(dbOf(y) * 10) / 10,
      })
    },
    onPointerUp: () => setDrag(null),
    onPointerCancel: () => setDrag(null),
  })
}
