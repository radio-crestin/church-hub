#!/usr/bin/env bun
/**
 * Draws the link previews (og:image, 1200 × 630) from the page itself: its
 * title slide, with the mark and name in a corner. Run against a served build
 * after the title or its fonts change, then build again:
 *
 *   PORT=4173 bun scripts/serve.ts &
 *   LANDING_URL=http://localhost:4173 bun scripts/captureOgImages.ts
 */
import { join } from 'node:path'
import { chromium } from '@playwright/test'

import { LOCALES, pagePath } from '../src/site'

const BASE_URL = process.env.LANDING_URL ?? 'http://localhost:4173'
const OUT_DIR = join(import.meta.dir, '../src/assets/og')
const SIZE = { width: 1200, height: 630 }

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: SIZE, colorScheme: 'dark' })
for (const locale of LOCALES) {
  await page.goto(`${BASE_URL}${pagePath(locale)}`, {
    waitUntil: 'networkidle',
  })
  await page.evaluate(({ width, height }) => {
    const stage = document.querySelector<HTMLElement>('.stage')
    const brand = document.querySelector('header a')?.cloneNode(true)
    if (!stage || !(brand instanceof HTMLElement)) {
      throw new Error('no stage or brand on the page')
    }
    Object.assign(stage.style, {
      position: 'fixed',
      inset: '0',
      width: `${width}px`,
      height: `${height}px`,
      aspectRatio: 'auto',
      borderRadius: '0',
      zIndex: '10',
    })
    Object.assign(brand.style, {
      position: 'absolute',
      left: '96px',
      bottom: '56px',
      color: '#ffffff',
      fontFamily: 'Inter Variable, sans-serif',
      fontSize: '22px',
      gap: '12px',
    })
    brand.querySelector('svg')?.setAttribute('width', '32')
    brand.querySelector('svg')?.setAttribute('height', '32')
    stage.append(brand)
  }, SIZE)
  await page.screenshot({ path: join(OUT_DIR, `og-${locale}.png`) })
  process.stdout.write(`✓ og-${locale}.png\n`)
}
await browser.close()
