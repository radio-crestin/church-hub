let probe: CanvasRenderingContext2D | null = null

/**
 * A token's colour as numbers. Any CSS colour: the build shortens `#ffffff`
 * to `#fff`, so the canvas normalises it to `#rrggbb` first.
 */
export function colorRgb(color: string): [number, number, number] {
  probe ??= document.createElement('canvas').getContext('2d')
  if (!probe) throw new Error('No 2D canvas to read a colour with')
  probe.fillStyle = '#000000'
  probe.fillStyle = color
  const value = Number.parseInt(String(probe.fillStyle).slice(1, 7), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}
