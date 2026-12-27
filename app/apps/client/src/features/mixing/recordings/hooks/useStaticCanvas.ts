import { type DependencyList, useEffect, useRef } from 'react'

/**
 * A canvas drawn once, and again when `deps`, its size or the theme change,
 * sharp on any screen. `draw` gets the context in CSS pixels.
 */
export function useStaticCanvas(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  deps: DependencyList,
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
    const paint = () => {
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      drawRef.current(ctx, width, height)
    }
    // It brings the size, the first one too: read from the canvas, each of a
    // recording's tracks laid the whole page out again.
    const resize = new ResizeObserver(([{ contentRect }]) => {
      width = Math.round(contentRect.width)
      height = Math.round(contentRect.height)
      paint()
    })
    resize.observe(canvas)
    // Light and dark switch with the `dark` class on <html>; meterColors reads it first.
    let frame = 0
    const theme = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(paint)
    })
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => {
      resize.disconnect()
      theme.disconnect()
      cancelAnimationFrame(frame)
    }
  }, deps)

  return ref
}
