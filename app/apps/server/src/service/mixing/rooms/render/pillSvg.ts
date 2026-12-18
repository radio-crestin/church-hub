import { svgRect, svgText, textWidth } from './svg'

/** A name in a dark rounded pill whose bottom centre is (x, bottom), as the 3D view floats it. */
export function pillSvg(
  text: string,
  x: number,
  bottom: number,
  k: number,
): string {
  const size = 11.5 * k
  const w = textWidth(text, size) + 16 * k
  const h = 19 * k
  return (
    svgRect(x - w / 2, bottom - h, w, h, {
      rx: 6 * k,
      fill: '#1a1f36',
      'fill-opacity': 0.95,
    }) +
    svgText(
      text,
      { x, y: bottom - h / 2 + size * 0.36 },
      {
        'font-size': size,
        'font-weight': 600,
        fill: '#ffffff',
        'text-anchor': 'middle',
      },
    )
  )
}
