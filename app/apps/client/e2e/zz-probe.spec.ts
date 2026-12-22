import { type APIRequestContext, type Browser, expect, type Page, test } from '@playwright/test'
import { setAppLanguage } from './helpers/app-language'
const OUT = process.env.PROBE_OUT as string
let songId = 0, versionId = 0, extraScreen = 0
const users: Record<string, number> = {}
const log = (...a: unknown[]) => console.log('PROBE', ...a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)))
const choose = (r: APIRequestContext, id: number | null) => r.put(`/api/songs/${songId}/chord-choice`, { data: { chordVersionId: id } })
async function theme(page: Page, t: string) {
  await page.addInitScript((v) => { localStorage.setItem('church-hub-theme', v); localStorage.setItem('church-hub-theme-preference', v) }, t)
  await page.emulateMedia({ colorScheme: t as 'dark' })
}
async function open(page: Page, lang: 'ro' | 'en' = 'ro') {
  await setAppLanguage(page, lang)
  await page.goto(`/songs/${songId}`)
  await expect(page.getByTestId('chord-version-picker')).toBeVisible({ timeout: 15000 })
}
const geo = (page: Page, prefix = 'song-control') => page.evaluate((p) => {
  const q = (id: string) => { const e = document.querySelector(`[data-testid="${id}"]`); if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left*10)/10, r: Math.round(b.right*10)/10, t: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) } }
  const row = q(`${p}-controls`), s = q('preview-screen-picker'), c = q('chord-version-picker'), pr = q(`${p}-prev`), n = q(`${p}-next`), lp = q('live-preview')
  const off = row && pr && n ? Math.round(((pr.l + n.r) / 2 - (row.l + row.r) / 2)*10)/10 : null
  const left = c ?? s
  return { row: row && row.w, off, gapLeft: pr && left ? pr.l - left.r : null, over: n && row ? row.r - n.r : null, s: s && [s.w, s.h, s.t], c: c && [c.w, c.h, c.t], pr: pr && [pr.w, pr.h, pr.t], n: n && n.w, lp, pageOver: document.documentElement.scrollWidth - innerWidth }
}, prefix)
const menuCheck = (page: Page) => page.getByRole('menu').evaluate((m) => {
  const b = m.getBoundingClientRect(); const i = 8
  return { box: [b.left, b.top, b.right, b.bottom].map(Math.round), win: [innerWidth, innerHeight], scroll: [m.scrollHeight, m.clientHeight], scrollW: [m.scrollWidth, m.clientWidth],
    corners: [b.left + i, b.right - i].flatMap((x) => [b.top + i, b.bottom - i].map((y) => m.contains(document.elementFromPoint(x, y)))), focus: (document.activeElement as HTMLElement)?.dataset.testid, checked: document.activeElement?.getAttribute('aria-checked') }
})
async function asUser(browser: Browser, id: number, viewport: { width: number, height: number }, extra = {}) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] }, viewport, ...extra })
  expect((await context.request.post('/api/auth/login', { data: { userId: id } })).ok()).toBe(true)
  return { context, page: await context.newPage() }
}
test.describe('probe', () => {
  test.beforeAll(async ({ request }) => {
    const song = await request.post('/api/songs', { data: { title: 'Probă acorduri', slides: Array.from({ length: 14 }, (_, k) => ({ content: `<p>Sfânt sfânt sfânt Domnul ${k}</p>`, chords: [{ wordIndex: 0, chord: 'G' }], sortOrder: k })) } })
    const d = (await song.json()).data; songId = d.id
    for (let k = 0; k < 8; k++) {
      const v = await request.post(`/api/songs/${songId}/chord-versions`, { data: { name: k === 0 ? 'Capo 2' : `Varianta cu nume foarte foarte lung pentru chitară ${k}`, chordsBySlideId: { [d.slides[0].id]: [{ wordIndex: 0, chord: 'D' }] } } })
      if (k === 0) versionId = (await v.json()).data.id
    }
    await choose(request, null)
    for (const [name, permissions] of Object.entries({
      viewer: ['songs.view', 'control_room.view', 'displays.view'],
      presenterNoScreens: ['songs.view', 'control_room.view', 'control_room.control', 'displays.view'],
      screensNoPresent: ['songs.view', 'control_room.view', 'displays.view', 'displays.edit'] })) {
      const u = await request.post('/api/users', { data: { name: `Probe ${name} ${Date.now()}`, permissions } })
      users[name] = (await u.json()).data.user.id
    }
    const screens = (await (await request.get('/api/screens')).json()).data
    log('screens', screens.map((s: { name: string, type: string }) => [s.name, s.type]))
    if (screens.length < 2) { const r = await request.post('/api/screens', { data: { name: 'Probe Stage', type: 'stage', isPreviewScreen: false } }); extraScreen = (await r.json()).data?.id }
  })
  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop')
    await request.delete(`/api/songs/${songId}`)
    for (const id of Object.values(users)) await request.delete(`/api/users/${id}`)
    if (extraScreen) await request.delete(`/api/screens/${extraScreen}`)
  })
  test('widths', async ({ page }) => {
    test.setTimeout(180000)
    for (const lang of ['ro', 'en'] as const) {
      await open(page, lang)
      for (const w of [1024, 1100, 1180, 1280, 1366, 1440, 1600, 1920]) {
        await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(350)
        log('W', lang, w, await geo(page))
      }
      await page.unrouteAll({ behavior: 'ignoreErrors' })
    }
    // the row squeezed by hand through every container width
    await page.setViewportSize({ width: 1600, height: 800 }); await page.waitForTimeout(300)
    let bad = 0
    for (let w = 200; w <= 480; w += 2) {
      await page.getByTestId('song-control-controls').evaluate((e, x) => { (e as HTMLElement).style.width = `${x}px` }, w)
      const g = await geo(page)
      if (Math.abs(g.off ?? 0) > 1 || (g.gapLeft ?? 0) < 0 || (g.over ?? 0) < 0) { bad++; log('SQUEEZE BAD', w, g) }
    }
    log('squeeze bad', bad)
  })
  test('looks', async ({ browser, request }) => {
    test.setTimeout(180000)
    for (const t of ['light', 'dark']) for (const pick of [null, versionId]) {
      await choose(request, pick)
      const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL, storageState: test.info().project.use.storageState as string, viewport: { width: 1440, height: 900 } })
      const page = await ctx.newPage(); await theme(page, t); await open(page)
      const tag = `${t}-${pick ? 'version' : 'default'}`
      const style = (id: string) => page.getByTestId(id).evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, color: s.color, shadow: s.boxShadow, fill: getComputedStyle(e.querySelector('svg')!).fill, title: (e as HTMLElement).title, aria: e.getAttribute('aria-label'), text: e.textContent, icon: e.querySelector('svg')!.getAttribute('class') } })
      log('STYLE', tag, await style('chord-version-picker'), await style('preview-screen-picker'))
      await page.screenshot({ path: `${OUT}/${tag}.png` })
      const c = page.getByTestId('song-control-controls'); await c.screenshot({ path: `${OUT}/${tag}-row.png` })
      await page.getByTestId('chord-version-picker').click(); log('MENU', tag, await menuCheck(page)); await page.screenshot({ path: `${OUT}/${tag}-chords-menu.png` })
      await page.keyboard.press('Escape')
      await page.getByTestId('preview-screen-picker').click(); log('MENU screen', tag, await menuCheck(page)); await page.screenshot({ path: `${OUT}/${tag}-screen-menu.png` })
      await ctx.close()
    }
  })
  test('short', async ({ page, request }) => {
    await choose(request, versionId); await open(page)
    for (const [w, h] of [[1440, 900], [1440, 600], [1280, 480], [1024, 400], [1024, 300], [1024, 240]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(350)
      for (const id of ['chord-version-picker', 'preview-screen-picker']) {
        const b = page.getByTestId(id); await b.scrollIntoViewIfNeeded()
        await b.click({ timeout: 4000 }).catch((e) => log('CLICK FAIL', w, h, id, String(e).slice(0, 200)))
        if (await page.getByRole('menu').count()) log('SHORT', w, h, id, (await b.boundingBox())!.y, await menuCheck(page))
        await page.keyboard.press('Escape')
      }
      await page.screenshot({ path: `${OUT}/short-${w}x${h}.png` })
    }
  })
  test('users', async ({ browser }) => {
    test.setTimeout(120000)
    for (const [name, id] of Object.entries(users)) for (const vp of [{ width: 1280, height: 800 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      const { context, page } = await asUser(browser, id, vp)
      await setAppLanguage(page, 'ro'); await page.goto(`/songs/${songId}`); await page.waitForTimeout(2500)
      log('USER', name, vp.width, 'chords', await page.getByTestId('chord-version-picker').count(), 'screen', await page.getByTestId('preview-screen-picker').count(), await geo(page))
      const c = page.getByTestId('chord-version-picker')
      if (await c.count()) { await c.first().click(); log('  items', await page.getByRole('menu').locator('button').evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.testid))); log('  menu', await menuCheck(page)) }
      await page.screenshot({ path: `${OUT}/user-${name}-${vp.width}.png` })
      await context.close()
    }
  })
  test('single screen', async ({ page }) => {
    await page.route('**/api/screens', async (route) => { if (route.request().method() !== 'GET') return route.continue(); const r = await route.fetch(); const b = await r.json(); b.data = b.data.filter((s: { type: string }) => s.type === 'primary').slice(0, 1); await route.fulfill({ response: r, json: b }) })
    await open(page); log('SINGLE', await page.getByTestId('preview-screen-picker').count(), await geo(page))
  })
  test('elsewhere', async ({ page }) => {
    await setAppLanguage(page, 'ro')
    for (const w of [1440, 390]) for (const p of ['/present', '/bible']) {
      await page.setViewportSize({ width: w, height: 844 }); await page.goto(p); await page.waitForTimeout(2500)
      log('PAGE', p, w, 'chords', await page.getByTestId('chord-version-picker').count(), await page.getByTestId('preview-screen-picker').evaluateAll((e) => e.map((x) => [(x as HTMLElement).title, x.querySelector('svg')!.getAttribute('class'), x.getBoundingClientRect().width])))
      const s = page.getByTestId('preview-screen-picker'); if (await s.count()) { await s.first().click(); log('  menu', await menuCheck(page)) }
      await page.screenshot({ path: `${OUT}/page${p.replace('/', '-')}-${w}.png` })
    }
  })
  test('tablet and phone', async ({ browser, request }) => {
    test.setTimeout(180000)
    await choose(request, versionId)
    for (const t of ['light', 'dark']) for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [820, 1180], [1000, 700]]) {
      const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL, storageState: test.info().project.use.storageState as string, viewport: { width: w, height: h }, hasTouch: true, isMobile: true })
      const page = await ctx.newPage(); await theme(page, t); await open(page)
      log('TOUCH', w, h, await geo(page), 'pickers', await page.getByTestId('chord-version-picker').count())
      await page.screenshot({ path: `${OUT}/touch-${t}-${w}.png` })
      await page.getByTestId('chord-version-picker').first().tap(); await page.waitForTimeout(200); log('  chords menu', await menuCheck(page))
      log('  rows', await page.getByRole('menu').locator('button').evaluateAll((b) => b.map((x) => Math.round(x.getBoundingClientRect().height))))
      await page.screenshot({ path: `${OUT}/touch-${t}-${w}-menu.png` })
      if (w < 768) { await page.touchscreen.tap(w / 2, 90); await page.waitForTimeout(200); log('  after outside tap menus', await page.getByRole('menu').count(), 'url', page.url(), 'live', (await (await request.get('/api/presentation/state')).text()).slice(0, 160)) }
      await ctx.close()
    }
  })
  test('stuck', async ({ page, request }) => {
    await choose(request, versionId); await page.setViewportSize({ width: 900, height: 700 }); await open(page)
    for (const id of ['chord-version-picker', 'preview-screen-picker']) {
      await page.getByTestId(id).click(); log('STUCK before', id, await menuCheck(page))
      await page.mouse.move(100, 600); await page.mouse.wheel(0, 600); await page.waitForTimeout(700)
      log('STUCK after', id, await page.getByRole('menu').count(), (await page.getByRole('menu').count()) ? await menuCheck(page) : '', await page.locator('[data-stuck]').evaluateAll((e) => e.map((x) => (x as HTMLElement).dataset.stuck)))
      await page.screenshot({ path: `${OUT}/stuck-${id}.png` })
      await page.keyboard.press('Escape'); await page.mouse.wheel(0, -2000); await page.waitForTimeout(600)
    }
  })
  test('keyboard', async ({ page, request }) => {
    await choose(request, versionId)
    await request.post('/api/presentation/temporary-song', { data: { songId, slideIndex: 1 } })
    await open(page)
    const state = async () => { const s = (await (await request.get('/api/presentation/state')).json()).data; return { hidden: s.isHidden, idx: s.temporaryContent?.data?.currentSlideIndex } }
    const focus = () => page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.testid ?? document.activeElement?.tagName)
    for (const id of ['chord-version-picker', 'preview-screen-picker']) {
      log('KEY state', await state())
      await page.getByTestId(id).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(200); log('KEY open', id, await menuCheck(page), await state())
      for (const k of ['ArrowDown', 'ArrowUp', 'End', 'Home', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'PageDown']) { await page.keyboard.press(k); await page.waitForTimeout(120); log('  ', k, await focus(), await state()) }
      await page.keyboard.press('Escape'); await page.waitForTimeout(200); log('  esc', await page.getByRole('menu').count(), await focus(), await state(), page.url())
      await page.keyboard.press('Space'); await page.waitForTimeout(200); log('  space', await page.getByRole('menu').count(), await state())
      await page.keyboard.press('Tab'); await page.waitForTimeout(200); log('  tab', await page.getByRole('menu').count(), await focus())
    }
    const p = page.getByTestId('chord-version-picker'); await p.focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Home'); await page.keyboard.press('Enter'); await page.waitForTimeout(800)
    log('KEY chose default', await p.getAttribute('title'), await p.getAttribute('data-value'), await focus(), await state())
    await page.keyboard.press('Enter'); await page.getByTestId('chord-version-new').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300); log('KEY dialog', await focus())
    await page.keyboard.press('Escape'); await page.waitForTimeout(300); log('KEY dialog esc', await page.getByTestId('chord-version-name-dialog').count(), await focus(), await state())
  })
})
