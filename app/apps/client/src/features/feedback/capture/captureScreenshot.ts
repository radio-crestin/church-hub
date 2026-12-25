import { createLogger } from '~/utils/logger'
import { clonePage } from './clonePage'
import { createPacer } from './createPacer'
import { eraseProbe, fontProbe, waitForFonts } from './fontProbe'
import { pageStyles } from './pageStyles'

const logger = createLogger('feedback:capture')
const MAX_WIDTH = 1920
/** The picture shows things where they end up, never halfway through an entrance. */
const STILL =
  '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'

const escapeXml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')

/** The letters a page's copy shows: its text, what is typed in it and its hints. */
const shownText = (html: HTMLElement) =>
  [
    html.textContent,
    ...[...html.querySelectorAll('input, textarea')].map(
      (field) =>
        `${field.getAttribute('value') ?? ''}${field.getAttribute('placeholder') ?? ''}`,
    ),
  ].join('')

/** Characters XML has no place for, which a pasted text may carry. */
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g

/** The page's copy inside an SVG, whose root stands for the page's own `<html>`. */
async function pageAsSvg(width: number, height: number, scale: number) {
  const pause = createPacer()
  const html = await clonePage({ scale, pause })
  await pause()
  const { css, fonts } = await pageStyles(shownText(html))
  await pause()
  const root = getComputedStyle(document.documentElement)
  const attributes = [...document.documentElement.attributes]
    .filter(({ name }) => /^(class|lang|dir|data-[\w-]+)$/.test(name))
    .map(({ name, value }) => ` ${name}="${escapeXml(value)}"`)
    .join('')
  const inline = `${document.documentElement.getAttribute('style') ?? ''};font-size:${root.fontSize}`
  const page = new XMLSerializer().serializeToString(html)
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"${attributes} style="${escapeXml(inline)}">`,
    `<style>${escapeXml(css)}${STILL}</style>`,
    `<foreignObject x="0" y="0" width="100%" height="100%">${page}</foreignObject>`,
    fontProbe(fonts),
    '</svg>',
  ].join('')
  return { svg: svg.replace(NOT_XML, ''), fontCount: fonts.length }
}

/**
 * What the user sees of the page (the window), as a picture, without the
 * tool's own overlays. The page is copied in short slices and drawn by the
 * browser from its own styles, so nothing on it stops meanwhile: not the
 * app, not a projector window that shares its thread.
 */
export async function captureScreenshot(): Promise<HTMLCanvasElement> {
  const width = window.innerWidth
  const height = window.innerHeight
  const scale = Math.min(window.devicePixelRatio || 1, MAX_WIDTH / width)
  const { svg, fontCount } = await pageAsSvg(width, height, scale)

  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  if (!(await waitForFonts(image, fontCount))) {
    logger.warn('the picture was drawn before its fonts were ready')
  }

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2D canvas to draw the picture on')
  context.fillStyle = getComputedStyle(document.body).backgroundColor
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.scale(scale, scale)
  context.drawImage(image, 0, 0)
  eraseProbe(context, fontCount, scale)
  return canvas
}
