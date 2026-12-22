import { type Page, test } from '@playwright/test'
import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
const log = (...a: unknown[]) => console.log('PROBE', ...a)
const link = (p: Page) => p.getByTestId('sidebar-link-mixing')
const row = (p: Page, v: string) => p.getByTestId('sidebar-mixing-view-' + v)
const S = (p: Page) => p.evaluate(() => {
  const g = document.querySelector('[data-submenu-row]')!.closest('[data-open]')! as HTMLElement
  const n = document.querySelector('[data-testid=main-sidebar] nav')! as HTMLElement
  return `${g.dataset.open} w${Math.round(n.getBoundingClientRect().width)} ${location.pathname}${location.search}`
})
const mid = async (p: Page) => { const b = (await link(p).boundingBox())!; return { x: b.x + 40, y: b.y + b.height / 2 } }
const rail = async (p: Page) => { await p.getByTestId('sidebar-collapse-toggle').click(); await p.mouse.move(900, 200); await p.waitForTimeout(600) }
const away = async (p: Page) => { await p.mouse.move(900, 200); await p.waitForTimeout(700) }
const watch = (p: Page) => p.evaluate(() => { const w = window as any; w.log = []; const g = document.querySelector('[data-submenu-row]')!.closest('[data-open]')! as HTMLElement; const t0 = performance.now(); w.mo?.disconnect(); w.mo = new MutationObserver(() => w.log.push(g.dataset.open + '@' + Math.round(performance.now() - t0))); w.mo.observe(g, { attributes: true, attributeFilter: ['data-open'] }) })
const seen = (p: Page) => p.evaluate(() => JSON.stringify((window as any).log))
test.beforeEach(async ({ page, request }) => { test.setTimeout(280000); await setAppLanguage(page, 'ro'); await connectFreshPracticeMixer(request) })

for (const h of [560, 720, 800, 900, 1080]) for (const r of [false, true]) test(`press ${h} ${r}`, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: h }); await page.goto('/songs'); if (r) await rail(page)
  let bad = 0
  for (const [wait, hold] of [[60, 120], [100, 100], [130, 90], [140, 200], [180, 90], [250, 90], [350, 80]]) {
    await page.goto('/songs'); await away(page); await link(page).scrollIntoViewIfNeeded()
    const m = await mid(page); await page.mouse.move(m.x, m.y, { steps: 2 }); await page.waitForTimeout(wait)
    await page.mouse.down(); await page.waitForTimeout(hold); await page.mouse.up(); await page.waitForTimeout(500)
    const s = await S(page); if (!s.startsWith('true') || !s.endsWith('/mixing')) { bad++; log('PRESS BAD', h, r, wait, hold, s) }
  }
  for (const id of ['livestream', 'gallery']) for (const w of [100, 250, 330, 450, 800]) {
    await page.goto('/songs'); await away(page); await link(page).scrollIntoViewIfNeeded()
    const m = await mid(page); await page.mouse.move(m.x, m.y, { steps: 2 }); await page.waitForTimeout(600)
    const b = (await page.getByTestId('sidebar-link-' + id).boundingBox())!
    const nb = (await page.getByTestId('main-sidebar').locator('nav').boundingBox())!
    if (b.y + 18 < nb.y) continue
    await page.mouse.move(b.x + 100, b.y + b.height / 2, { steps: 4 }); await page.waitForTimeout(w); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(500)
    const s = await S(page); if (!s.includes('/' + id)) { bad++; log('UP BAD', h, r, id, w, s) }
  }
  log('done', h, r, 'bad', bad)
})
test('misc', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1080 })
  for (const r of [false, true]) {
    await page.goto('/bible'); await page.waitForTimeout(400); if (r) await rail(page)
    await page.getByTestId('sidebar-link-songs').click(); await away(page)
    const m = await mid(page)
    await page.mouse.move(m.x, m.y); await page.waitForTimeout(500); await page.goBack(); await page.waitForTimeout(700); log(r, 'back', await S(page))
    await page.mouse.move(m.x + 3, m.y + 2, { steps: 3 }); await page.waitForTimeout(600); log(r, 'back then moved on the row', await S(page)); await away(page)
    // from mixing back with mouse on row, then move
    await page.mouse.move(m.x, m.y); await page.waitForTimeout(400); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(500); log(r, 'mixing', await S(page)); await page.goBack(); await page.waitForTimeout(600); log(r, 'back from mixing', await S(page)); await page.mouse.move(m.x + 5, m.y + 2, { steps: 3 }); await page.waitForTimeout(500); log(r, 'then moved', await S(page)); await away(page)
    // F key
    await page.goto('/songs'); await away(page); await page.mouse.move(m.x, m.y); await page.waitForTimeout(500); await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); await page.keyboard.press('F2'); await page.waitForTimeout(700); log(r, 'F2', await S(page)); await away(page)
    // leaves: to the page, to header, footer, window
    for (const [n, x, y] of [['page', 900, 300], ['header', 40, 20], ['footer', 40, 1060], ['songs row', 40, 0]] as [string, number, number][]) {
      await page.goto('/songs'); await away(page); await page.mouse.move(m.x, m.y); await page.waitForTimeout(500); await watch(page)
      const sy = y || (await page.getByTestId('sidebar-link-songs').boundingBox())!.y + 10
      await page.mouse.move(x, sy, { steps: 3 }); await page.waitForTimeout(1200); log(r, 'left to', n, await seen(page), await S(page)); await away(page); log(r, ' then away', await seen(page))
    }
    // chevron twice fast, from another page and on mixing
    if (!r) for (const from of ['/songs', '/mixing']) {
      await page.goto(from); await away(page); const c = page.getByRole('button', { name: 'Vederile paginii Mixer' }); const b = (await c.boundingBox())!
      await watch(page); await page.mouse.click(b.x + 10, b.y + 10); await page.waitForTimeout(150); await page.mouse.click(b.x + 10, b.y + 10, { clickCount: 2 }); await page.waitForTimeout(500); log('chevron twice', from, await seen(page), await S(page)); await away(page); log('  away', await S(page))
    }
    // two views clicked quickly
    await page.goto('/mixing'); await away(page); await page.mouse.move(m.x, m.y); await page.waitForTimeout(500)
    if (!r) { const a = (await row(page, 'service').boundingBox())!, b = (await row(page, 'console').boundingBox())!; await page.mouse.click(a.x + 60, a.y + 10); await page.mouse.click(b.x + 60, b.y + 10); await page.waitForTimeout(600); log('two views', await S(page)) }
    // ctrl-click a view opens a tab, stays here
    await page.goto('/songs'); await away(page); await page.mouse.move(m.x, m.y); await page.waitForTimeout(800); const n = page.context().pages().length
    await row(page, 'rooms').click({ modifiers: ['Control'] }); await page.waitForTimeout(900); log(r, 'ctrl view tabs +', page.context().pages().length - n, await S(page))
    for (const p of page.context().pages()) if (p !== page) await p.close()
    await away(page)
    // keyboard: opened by keys, pointer resting on list, tab out
    await page.goto('/songs'); await away(page)
    if (r) { await link(page).focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); log('keys', await S(page)); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(700); log('keys stays', await S(page)); for (let i = 0; i < 9; i++) await page.keyboard.press('Tab'); await page.waitForTimeout(700); log('keys tabbed out', await S(page)); await link(page).focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(600); log('keys left', await S(page), await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))) }
    // right click menu
    await page.mouse.move(m.x, m.y); await page.waitForTimeout(500); await page.mouse.click(m.x, m.y, { button: 'right' }); await page.waitForTimeout(700); log(r, 'menu', await S(page)); await page.keyboard.press('Escape'); await away(page); log(r, 'menu closed', await S(page))
    // crossing
    await watch(page); for (let i = 0; i <= 8; i++) { await page.mouse.move(m.x, m.y - 40 + i * 10) } await away(page); log(r, 'cross', await seen(page))
    await page.goto('/songs'); await away(page); await page.keyboard.press('Tab')
    // escape, then moving in the list
    await page.mouse.move(m.x, m.y); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(400); log(r, 'esc', await S(page)); await page.mouse.move(m.x, m.y - 60); await page.waitForTimeout(100); await page.mouse.move(m.x, m.y); await page.waitForTimeout(500); log(r, 'esc, off and on', await S(page)); await away(page)
  }
})
