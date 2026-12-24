import { blobToDataUrl } from './blobToDataUrl'
import { isInUnicodeRange } from './isInUnicodeRange'

interface FontFaceRule {
  css: string
  family: string
  range: string | null
  url: string
}

/** A web font in the picture's styles, and a letter the page draws with it. */
export interface EmbeddedFont {
  family: string
  weight: string
  style: string
  sample: string
}

interface Sheet {
  css: string
  fonts: FontFaceRule[]
}

const FONT_FACE = /@font-face\s*\{[^}]*\}/g
const sheets = new Map<string, Promise<Sheet>>()
const fontUrls = new Map<string, Promise<string>>()

const declared = (rule: string, name: string) =>
  new RegExp(`${name}\\s*:\\s*([^;}]+)`)
    .exec(rule)?.[1]
    .trim()
    .replace(/^["']|["']$/g, '') ?? null

/** A stylesheet's rules, and its web fonts apart (a picture embeds only those it shows). */
function parseSheet(text: string, base: string): Sheet {
  const fonts: FontFaceRule[] = []
  const css = text.replace(FONT_FACE, (rule) => {
    const url = /url\(\s*["']?([^"')]+)/.exec(rule)?.[1]
    const family = declared(rule, 'font-family')
    if (url && family) {
      fonts.push({
        css: rule,
        family,
        range: declared(rule, 'unicode-range'),
        url: new URL(url, base).href,
      })
    }
    return ''
  })
  return { css, fonts }
}

/** A linked stylesheet never changes under its address (built files are named by content); read once. */
function linkedSheet(href: string): Promise<Sheet> {
  let sheet = sheets.get(href)
  if (!sheet) {
    sheet = fetch(href)
      .then((response) => response.text())
      .then((text) => parseSheet(text, href))
    sheets.set(href, sheet)
    sheet.catch(() => sheets.delete(href))
  }
  return sheet
}

function fontDataUrl(url: string): Promise<string> {
  let font = fontUrls.get(url)
  if (!font) {
    font = fetch(url)
      .then((response) => response.blob())
      .then(blobToDataUrl)
    fontUrls.set(url, font)
    font.catch(() => fontUrls.delete(url))
  }
  return font
}

/** A weight to draw a variable font's sample with ("100 900" is a range). */
const oneWeight = (weight: string | null) =>
  !weight ? '400' : weight.includes(' ') ? '700' : weight

/** The web fonts the page draws its text with, embedded. */
async function embedFonts(rules: FontFaceRule[], text: string) {
  const loaded = new Set(
    [...document.fonts]
      .filter((face) => face.status === 'loaded')
      .map((face) => face.family.replace(/^["']|["']$/g, '')),
  )
  const letters = [...new Set(text.match(/[\p{L}\p{N}]/gu))]
  const used = rules.flatMap((rule) => {
    if (!loaded.has(rule.family)) return []
    const sample = letters.find((letter) =>
      isInUnicodeRange(rule.range, letter),
    )
    return sample ? [{ ...rule, sample }] : []
  })
  const css = await Promise.all(
    used.map(async ({ css, url }) =>
      css
        .replace(/src\s*:[^;}]+/, `src:url(${await fontDataUrl(url)})`)
        .replace(/font-display\s*:[^;}]+/, 'font-display:block'),
    ),
  )
  const fonts: EmbeddedFont[] = used.map(({ family, sample, css }) => ({
    family,
    sample,
    weight: oneWeight(declared(css, 'font-weight')),
    style: declared(css, 'font-style') ?? 'normal',
  }))
  return { css: css.join(''), fonts }
}

/** What only the device knows; inside a picture, a browser answers as for no mouse at all. */
const DEVICE_FEATURE =
  /\((?:any-hover|any-pointer|hover|pointer|display-mode|prefers-[\w-]+)\s*:\s*[\w-]+\)/g

/** The styles with this device's answers to its media features already in them. */
function answerDeviceFeatures(css: string): string {
  const answers = new Map<string, string>()
  return css.replace(DEVICE_FEATURE, (feature) => {
    let answer = answers.get(feature)
    if (!answer) {
      answer = window.matchMedia(feature).matches
        ? '(min-width:0)'
        : '(max-width:0)'
      answers.set(feature, answer)
    }
    return answer
  })
}

const openSheets = () =>
  Promise.all(
    [...document.styleSheets]
      .filter((sheet) => !sheet.disabled)
      .map((sheet) =>
        sheet.href
          ? linkedSheet(sheet.href)
          : parseSheet(sheet.ownerNode?.textContent ?? '', document.baseURI),
      ),
  )

/** Reads the page's stylesheets ahead of time, so the first picture doesn't wait for them. */
export async function preparePageStyles(): Promise<void> {
  await openSheets()
}

/** Every style of the page, with the web fonts `text` is drawn with embedded. */
export async function pageStyles(text: string) {
  const open = await openSheets()
  const { css, fonts } = await embedFonts(
    open.flatMap((sheet) => sheet.fonts),
    text,
  )
  const rules = answerDeviceFeatures(open.map((sheet) => sheet.css).join('\n'))
  return { css: css + rules, fonts }
}
