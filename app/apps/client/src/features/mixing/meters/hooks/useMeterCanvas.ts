import { useEffect, useRef } from 'react'

import { addMeterDraw } from '../utils/meterLoop'

/**
 * A canvas drawn on every frame of the meter loop, sharp on any screen: its
 * backing store follows its CSS size times the device pixel ratio. `draw`
 * gets the context in CSS pixels.
 */
export function useMeterCanvas(
  draw: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    now: number,
  ) => void,
) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawRef = useRef(draw)
  drawRef.current = draw

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let width = 0
    let height = 0
    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      // A resize clears the canvas: draw it again even while the loop rests.
      drawRef.current(ctx, width, height, performance.now())
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    const stop = addMeterDraw((now) => {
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
