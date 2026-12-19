import { type RefObject, useLayoutEffect, useState } from 'react'

import { MIN_HIT_PX } from '../constants'

/**
 * A hit area's radius in an SVG's own units, never under MIN_HIT_PX across
 * as rendered (a phone shrinks the SVG): `radius` when it is already larger.
 * `viewBox` re-measures when the drawing's units change without a resize.
 */
export function useMinHitRadius(
  svgRef: RefObject<SVGSVGElement | null>,
  radius: number,
  viewBox: string,
) {
  const [unitsPerPx, setUnitsPerPx] = useState(0)
  useLayoutEffect(() => {
    const svg = svgRef.current
    if (!svg || !viewBox) return
    const measure = () => {
      const scale = svg.getScreenCTM()?.a
      if (scale) setUnitsPerPx(1 / scale)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(svg)
    measure()
    return () => observer.disconnect()
  }, [svgRef, viewBox])
  return Math.max(radius, (unitsPerPx * MIN_HIT_PX) / 2)
}
