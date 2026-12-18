/** The few SVG elements the room pictures are drawn with, as strings. */

type Attrs = Record<string, string | number | undefined>
type Point = { x: number; y: number }

/** A coordinate, to the hundredth of a pixel. */
const num = (n: number) => String(Math.round(n * 100) / 100)

export const escapeXml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const attrs = (a: Attrs) =>
  Object.entries(a)
    .filter(([, v]) => v !== undefined)
    .map(
      ([k, v]) =>
        ` ${k}="${typeof v === 'number' ? num(v) : escapeXml(String(v))}"`,
    )
    .join('')

const pointList = (pts: Point[]) =>
  pts.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')

export const svgPolygon = (pts: Point[], a: Attrs) =>
  `<polygon points="${pointList(pts)}"${attrs(a)}/>`

export const svgPolyline = (pts: Point[], a: Attrs) =>
  `<polyline points="${pointList(pts)}"${attrs({ fill: 'none', ...a })}/>`

export const svgLine = (from: Point, to: Point, a: Attrs) =>
  svgPolyline([from, to], a)

export const svgCircle = (c: Point, r: number, a: Attrs) =>
  `<circle cx="${num(c.x)}" cy="${num(c.y)}" r="${num(r)}"${attrs(a)}/>`

export const svgRect = (x: number, y: number, w: number, h: number, a: Attrs) =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${attrs(a)}/>`

export const svgText = (text: string, at: Point, a: Attrs) =>
  `<text x="${num(at.x)}" y="${num(at.y)}"${attrs(a)}>${escapeXml(text)}</text>`

/** A whole picture on a white background. */
export const svgDocument = (width: number, height: number, body: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif">${svgRect(0, 0, width, height, { fill: '#ffffff' })}${body.join('')}</svg>`

/** About how wide a line of Inter is, for the boxes behind text. */
export const textWidth = (text: string, size: number) =>
  text.length * size * 0.56
