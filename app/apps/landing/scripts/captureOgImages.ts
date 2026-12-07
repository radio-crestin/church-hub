#!/usr/bin/env bun
/**
 * Draws the link previews (og:image, 1200 × 630) from the page itself: its
 * title and its three facts as a slide, with the mark and name in a corner. Run against a served build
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
    const title = document.querySelector('h1')?.textContent
    const facts = [...document.querySelectorAll('.hero-facts li')].map(
      (fact) => fact.textContent,
    )
    const brand = document.querySelector('header a')?.cloneNode(true)
    if (!title || facts.length === 0 || !(brand instanceof HTMLElement)) {
      throw new Error('no title, facts or brand on the page')
    }
    // A slide, as on the church's screen: black, white Fira Sans.
    const card = document.createElement('div')
    Object.assign(card.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '100',
      width: `${width}px`,
      height: `${height}px`,
      boxSizing: 'border-box',
      padding: '0 96px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      background: '#000000',
      color: '#ffffff',
      fontFamily: 'Fira Sans, sans-serif',
      fontWeight: '600',
    })
    const heading = document.createElement('p')
    heading.textContent = title
    Object.assign(heading.style, {
      fontSize: '76px',
      lineHeight: '1.08',
      maxWidth: '20ch',
      textWrap: 'balance',
    })
    const line = document.createElement('p')
    line.textContent = facts.join(' · ')
    Object.assign(line.style, {
      marginTop: '28px',
      fontSize: '26px',
      color: '#a6a6a6',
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
    card.append(heading, line, brand)
    document.body.append(card)
  }, SIZE)
  await page.screenshot({ path: join(OUT_DIR, `og-${locale}.png`) })
  process.stdout.write(`✓ og-${locale}.png\n`)
}
await browser.close()
