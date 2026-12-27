import { useEffect, useRef } from 'react'

import { meterColors } from '../utils/meterColors'
import { addBarDraw, addMeterDraw } from '../utils/meterLoop'

/**
 * A canvas drawn on every frame of the meter loop, sharp on any screen: its
 * backing store follows its CSS size times the device pixel ratio. `draw`
 * gets the context in CSS pixels.
 *
 * With `look`, for a bar: drawn at the bars' own rate, and only when it
 * changes. It moves the meter and names what would show, for the canvas'
 * height in device pixels. A mixer has a hundred meters, most of them still.
 */
export function useMeterCanvas(
  draw: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
  ) => void,
  look?: (pixels: number, now: number) => string,
) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawRef = useRef(draw)
  drawRef.current = draw
  const lookRef = useRef(look)
  lookRef.current = look

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let width = 0
    let height = 0
    // The observer brings the size, the first one too, before the page is
    // painted. Read from the canvas instead, each of a mixer's hundred meters
    // laid the whole page out again: over a minute, on Linux.
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const ratio = window.devicePixelRatio || 1
      width = Math.round(contentRect.width)
      height = Math.round(contentRect.height)
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      // A resize clears the canvas: draw it again even while the loop rests.
      drawRef.current(ctx, width, height, performance.now())
    })
    observer.observe(canvas)
    let shown: string | undefined
    let shownColors = meterColors()
    const add = lookRef.current ? addBarDraw : addMeterDraw
    const stop = add((now) => {
      if (!width) return
      const next = lookRef.current?.(canvas.height, now)
      const colors = meterColors()
      if (next !== undefined && next === shown && colors === shownColors) return
      shown = next
      shownColors = colors
      ctx.clearRect(0, 0, width, height)
      drawRef.current(ctx, width, height, now)
    })
    return () => {
      observer.disconnect()
      stop()
    }
  }, [])

  return ref
}
