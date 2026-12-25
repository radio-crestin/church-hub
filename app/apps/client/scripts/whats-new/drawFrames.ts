import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Browser } from '@playwright/test'

import { CLIP_AT, CLIP_SIZE, VIDEO_SIZE } from './sizes'
import type { Highlight } from '../../src/features/release-notes/types'

const APP_ICON = join(import.meta.dirname, '../../../../tauri/app-icon.svg')
const FONTS = dirname(
  createRequire(import.meta.url).resolve(
    '@fontsource-variable/inter/package.json',
  ),
)

const dataUrl = (file: string, type: string) =>
  `data:${type};base64,${readFileSync(file).toString('base64')}`

const fontFace = (subset: string, range: string) =>
  `@font-face{font-family:Inter;font-weight:100 900;unicode-range:${range};src:url(${dataUrl(join(FONTS, 'files', `inter-${subset}-wght-normal.woff2`), 'font/woff2')})}`

/** DESIGN.md's dark theme: the page's grey, white and the quieter label. */
const STYLE = `
${fontFace('latin', 'U+0000-00FF,U+2000-206F')}
${fontFace('latin-ext', 'U+0100-02BA,U+1E00-1EFF')}
*{box-sizing:border-box;margin:0}
body{width:${VIDEO_SIZE.width}px;height:${VIDEO_SIZE.height}px;overflow:hidden;font-family:Inter;color:#fff}
.title{height:100%;background:#111;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px}
.title img{width:112px;height:112px;border-radius:26px}
.title h1{font-size:64px;font-weight:600;letter-spacing:-.02em}
.clip{position:absolute;left:${CLIP_AT.x - 1}px;top:${CLIP_AT.y - 1}px;width:${CLIP_SIZE.width + 2}px;height:${CLIP_SIZE.height + 2}px;border:1px solid #3d3d3d;border-radius:10px;box-shadow:0 0 0 2000px #111}
.caption{position:absolute;left:0;right:0;top:${CLIP_AT.y + CLIP_SIZE.height + 60}px;text-align:center}
.caption h1{font-size:38px;font-weight:600}
.caption p{margin-top:6px;font-size:26px;color:#a6a6a6}`

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

async function draw(browser: Browser, body: string, file: string) {
  const page = await browser.newPage({ viewport: VIDEO_SIZE })
  await page.setContent(
    `<!doctype html><meta charset="utf-8"><style>${STYLE}</style>${body}`,
  )
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: file, omitBackground: true })
  await page.close()
}

/** The first seconds: the app's icon and the title. */
export const drawTitle = (browser: Browser, title: string, file: string) =>
  draw(
    browser,
    `<div class="title"><img src="${dataUrl(APP_ICON, 'image/svg+xml')}"><h1>${escape(title)}</h1></div>`,
    file,
  )

/**
 * What stands around a clip: its highlight as a caption, so the video is
 * understood without sound too, and a hole where the clip shows through.
 */
export const drawCaption = (
  browser: Browser,
  { title, text }: Highlight,
  file: string,
) =>
  draw(
    browser,
    `<div class="clip"></div><div class="caption"><h1>${escape(title)}</h1><p>${escape(text)}</p></div>`,
    file,
  )
