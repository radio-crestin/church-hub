import { copyFileSync } from 'node:fs'
import { type Browser, expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { label } from './helpers/background-media'

// Throwaway: films the round-2 clips for the task video. Never committed.
const REC =
  '/home/sf/projects/church-hub/.superfactory/worktrees/T-314/.demo/T-314/rec'
const SIZE = { width: 1920, height: 1080 }

const VERSE = {
  content:
    '<p>Cât de mare ești Tu, Doamne,</p><p>Sfânt și minunat în toate</p>',
  chords: [
    { wordIndex: 0, chord: 'G' },
    { wordIndex: 2, chord: 'D' },
    { wordIndex: 4, chord: 'Em' },
    { wordIndex: 5, chord: 'C' },
    { wordIndex: 7, chord: 'G' },
    { wordIndex: 9, chord: 'D7' },
    { wordIndex: 11, chord: 'Gsus4' },
  ],
}

async function film(
  browser: Browser,
  name: string,
  body: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: `${REC}/raw-${name}`, size: SIZE },
    storageState: test.info().project.use.storageState,
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  await body(page)
  const video = page.video()!
  await context.close()
  copyFileSync(await video.path(), `${REC}/${name}.mp4`)
}

test.describe.configure({ mode: 'serial', timeout: 240_000 })

let songId: number
let chordsId: number

test.beforeAll(async ({ request }) => {
  const song = await (
    await request.post('/api/songs', {
      data: {
        title: `Cât de mare ești ${Date.now()}`,
        slides: [
          { content: VERSE.content, sortOrder: 0, chords: VERSE.chords },
          { content: '<p>Sfânt și minunat în toate</p>', sortOrder: 1 },
        ],
      },
    })
  ).json()
  songId = song.data.id
  const all = (await (await request.get('/api/screens')).json()).data as Array<{
    id: number
    name: string
  }>
  chordsId = all.find((s) => s.name === 'Chords')!.id
})

test('chord look in the screen editor', async ({ browser }) => {
  await film(browser, 'look', async (page) => {
    await page.goto(`/settings/screens?screen=${chordsId}`)
    const card = page.locator(
      `[data-testid="screen-card"][data-screen-id="${chordsId}"]`,
    )
    await card
      .getByRole('button', {
        name: label('settings', 'sections.screens.actions.edit'),
      })
      .click()
    const look = page.getByTestId('screen-editor-chord-look')
    await expect(look).toBeVisible({ timeout: 15000 })
    await look.scrollIntoViewIfNeeded()
    await page.waitForTimeout(1500)
    // Font
    await look.getByRole('combobox').click()
    await page.waitForTimeout(600)
    await page.getByRole('option', { name: 'Lora' }).click()
    await page.waitForTimeout(1200)
    // Colour
    await look.getByText('Automatic', { exact: false }).click()
    await page.waitForTimeout(600)
    await look.getByRole('textbox').fill('#ff6f91')
    await page.waitForTimeout(1200)
    // Italic, not bold
    await look.getByText('Italic', { exact: true }).click()
    await page.waitForTimeout(600)
    await look.getByText('Bold', { exact: true }).click()
    await page.waitForTimeout(1000)
    // Size and spacing
    const scale = page.getByTestId('screen-editor-chord-scale')
    await scale.focus()
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(250)
    }
    const spacing = page.getByTestId('screen-editor-chord-spacing')
    await spacing.focus()
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(250)
    }
    await page.waitForTimeout(2000)
  })
})

test('chord on a letter in the slide editor', async ({ browser, request }) => {
  await film(browser, 'letter', async (page) => {
    await page.goto(`/songs/${songId}?edit=slides`)
    await page.getByTestId('stage-thumbnail').first().click()
    const toggle = page.getByTestId('slide-chords-toggle')
    await expect(toggle).toBeVisible({ timeout: 15000 })
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click()
    }
    const editor = page.getByTestId('slide-chord-editor')
    await expect(editor).toBeVisible()
    await page.waitForTimeout(1200)
    await editor
      .getByTestId('slide-chord-word')
      .filter({ hasText: 'Sfânt' })
      .click()
    const letters = page.getByTestId('slide-chord-letter')
    await expect(letters.first()).toBeVisible()
    await page.waitForTimeout(1500)
    await letters.nth(2).click()
    await page.waitForTimeout(2000)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
  })
  // The saved letter on the Chords screen.
  await film(browser, 'letter-screen', async (page) => {
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await page.goto(`/screen/${chordsId}`)
    await expect(page.locator('[data-chord="G"]').first()).toBeVisible({
      timeout: 15000,
    })
    await page.waitForTimeout(3000)
  })
})

test('Amin bottom right on the Chords screen', async ({ browser, request }) => {
  await film(browser, 'amen', async (page) => {
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 1 },
    })
    await page.goto(`/screen/${chordsId}`)
    await expect(
      page.locator('[data-line]').filter({ hasText: /^Amin!$/ }),
    ).toBeVisible({ timeout: 15000 })
    await page.waitForTimeout(3500)
  })
  await request.post('/api/presentation/stop')
  await request.delete(`/api/songs/${songId}`)
})
