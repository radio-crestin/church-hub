#!/usr/bin/env bun
/**
 * Turns the raw screenshots into the page's AVIF and WebP files, at each
 * width in SCREENSHOTS. Needs ImageMagick 7 (`magick`) with AVIF support.
 *
 *   bun scripts/optimizeScreenshots.ts <raw dir> [name ...]
 *
 * With names, only those screenshots are encoded (the others keep theirs).
 * <raw dir> holds one folder per locale and theme (`ro-dark`, `en-light`, …),
 * each with the PNGs readme-screenshots.ts wrote (`songs-view.png`, …).
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
  FORMATS,
  SCREENSHOTS,
  type ScreenshotName,
  type ScreenshotSpec,
  screenshotPath,
  THEMES,
} from '../src/screenshots'
import { LOCALES } from '../src/site'

const QUALITY = { avif: '62', webp: '82' }
const ASSETS = join(import.meta.dir, '../src/assets')

const [rawDir, ...only] = process.argv.slice(2)
if (!rawDir)
  throw new Error('usage: optimizeScreenshots.ts <raw dir> [name ...]')
const names = (Object.keys(SCREENSHOTS) as ScreenshotName[]).filter(
  (name) => only.length === 0 || only.includes(name),
)

function encode(
  input: string,
  name: ScreenshotName,
  output: string,
  width: number,
  format: 'avif' | 'webp',
) {
  const { crop: area }: ScreenshotSpec = SCREENSHOTS[name]
  const crop = area
    ? ['-crop', `${area.width}x${area.height}+${area.x}+${area.y}`, '+repage']
    : []
  mkdirSync(dirname(output), { recursive: true })
  execFileSync(
    'magick',
    [
      input,
      ...crop,
      '-resize',
      `${width}x`,
      '-strip',
      '-quality',
      QUALITY[format],
      output,
    ],
    { stdio: 'pipe', timeout: 120_000 },
  )
}

for (const locale of LOCALES) {
  for (const theme of THEMES) {
    for (const name of names) {
      const input = join(rawDir, `${locale}-${theme}`, `${name}.png`)
      for (const width of SCREENSHOTS[name].widths) {
        for (const format of FORMATS) {
          const path = screenshotPath(locale, name, theme, width, format)
          encode(input, name, join(ASSETS, path), width, format)
        }
      }
      process.stdout.write(`✓ ${locale} ${theme} ${name}\n`)
    }
  }
}
