import { mkdirSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { setAppLanguage } from './helpers/app-language'

const OUT = process.env.FILM_OUT as string
for (const [theme, lang] of [['light', 'en'], ['dark', 'ro']] as const)
  for (const [name, path, width] of [['songs', '/songs', 390], ['song', '/songs/ID', 390], ['bible', '/bible', 360], ['present', '/present', 390], ['wide', '/songs', 800], ['computer', '/songs', 1280]] as const)
    for (const live of [true, false])
      test(`${theme} ${name} ${live}`, async ({ page, request }) => {
        mkdirSync(OUT, { recursive: true })
        const made = await request.post('/api/songs', { data: { title: 'Film song', slides: [1, 2, 3].map((n) => ({ content: `<p>Verse ${n}</p>`, sortOrder: n })) } })
        const id = (await made.json()).data.id
        await page.route('**/api/settings/app_settings/theme', (r) => r.fulfill({ json: { data: { key: 'theme', value: theme } } }))
        await page.addInitScript((t) => localStorage.setItem('church-hub-theme', t), theme)
        await page.route('**/api/backup/job', (r) => r.fulfill({ json: { data: { job: { id: 'film', kind: 'backup', target: 'local', scheduled: false, status: 'running', step: 'copying', percent: 54, startedAt: Date.now(), finishedAt: null } } } }))
        await setAppLanguage(page, lang)
        await page.setViewportSize({ width, height: 844 })
        if (live) await request.post('/api/presentation/temporary-song', { data: { songId: id, slideIndex: 1 } })
        else await request.post('/api/presentation/clear')
        await page.goto(path.replace('ID', String(id)))
        await expect(page.getByTestId('backup-progress-popup')).toBeVisible({ timeout: 20000 })
        if (live && width < 700) await expect(page.locator('[data-testid$="-live-thumbnail"]:visible').first()).toBeVisible()
        await page.waitForLoadState('networkidle').catch(() => {})
        await page.screenshot({ path: `${OUT}/${theme}-${name}-${live ? 'live' : 'idle'}.png` })
        await request.delete(`/api/songs/${id}`)
      })
