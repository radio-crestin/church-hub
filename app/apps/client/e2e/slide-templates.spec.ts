import fs from 'node:fs'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  deleteUploadedMedia,
  HEAVY_GIF,
  label,
  uploadMedia,
  WEBM_FIXTURE,
} from './helpers/background-media'

/**
 * CH-184: slides are drawn with templates. Settings → Templates lists them as
 * they look; each screen picks one with a single choice, and a built-in template is never changed,
 * editing it saves a copy.
 */

interface Template {
  id: number
  name: string
  bundledKey: string | null
  layouts: Record<string, Record<string, unknown> & { background: unknown }>
}

async function templates(request: APIRequestContext): Promise<Template[]> {
  return (await (await request.get('/api/slide-templates')).json()).data
}

async function createScreen(request: APIRequestContext, name: string) {
  const created = await request.post('/api/screens', {
    data: { name, type: 'primary' },
  })
  expect(created.ok()).toBe(true)
  return (await created.json()).data as { id: number; templateId: number }
}

/** A copy of Classic with a background nobody would pick by chance. */
async function redTemplate(request: APIRequestContext, name: string) {
  const classic = (await templates(request)).find(
    (template) => template.bundledKey === 'classic',
  ) as Template
  const copy = (
    await (
      await request.post('/api/slide-templates', {
        data: { name, fromId: classic.id },
      })
    ).json()
  ).data as Template
  const layouts = Object.fromEntries(
    Object.entries(copy.layouts).map(([kind, layout]) => [
      kind,
      {
        ...layout,
        background: { type: 'color', color: '#ff0000', opacity: 1 },
      },
    ]),
  )
  const saved = await request.put(`/api/slide-templates/${copy.id}`, {
    data: { layouts },
  })
  expect(saved.ok()).toBe(true)
  return { ...copy, layouts }
}

function screenCard(page: Page, screenId: number) {
  return page.locator(
    `[data-testid="screen-card"][data-screen-id="${screenId}"]`,
  )
}

test.describe('Slide templates', () => {
  test('a screen picks another template in one choice and draws with it', async ({
    page,
    context,
    request,
  }) => {
    const name = `E2E Tpl Pick ${Date.now()}`
    const screen = await createScreen(request, name)
    const red = await redTemplate(request, `${name} red`)
    try {
      await page.goto(`/settings/screens?screen=${screen.id}`)
      const card = screenCard(page, screen.id)
      // The selector opens every template drawn as it looks: a click uses it.
      await card.getByTestId('screen-theme-picker').click()
      await page
        .getByTestId('screen-theme-picker-dialog')
        .getByTestId(`template-choice-${red.id}`)
        .click()
      await expect(card.getByTestId('screen-theme-picker-value')).toHaveText(
        red.name,
      )
      await expect
        .poll(
          async () =>
            (await (await request.get(`/api/screens/${screen.id}`)).json()).data
              .templateId,
        )
        .toBe(red.id)

      // The projection draws the template's background.
      const display = await context.newPage()
      await display.goto(`/screen/${screen.id}`)
      await expect
        .poll(() =>
          display.evaluate(() =>
            [...document.querySelectorAll('div')].some(
              (el) => getComputedStyle(el).backgroundColor === 'rgb(255, 0, 0)',
            ),
          ),
        )
        .toBe(true)

      // A template in use can't be deleted: the page says who uses it.
      await page.goto('/settings/themes')
      await page
        .locator(`[data-testid="template-card"][data-template-id="${red.id}"]`)
        .getByRole('button', {
          name: label('presentation', 'templates.actions.delete'),
        })
        .click()
      // "Used by <screen>": the alert, not the delete confirmation.
      await expect(page.locator('dialog[open]')).toContainText(name)
      expect(
        (await request.delete(`/api/slide-templates/${red.id}`)).status(),
      ).toBe(409)
    } finally {
      await request.delete(`/api/screens/${screen.id}`)
      await request.delete(`/api/slide-templates/${red.id}`)
    }
  })

  test('editing a built-in template saves a copy and leaves it as it was', async ({
    page,
    request,
  }) => {
    const before = await templates(request)
    const classic = before.find(
      (template) => template.bundledKey === 'classic',
    ) as Template
    await page.goto('/settings/themes')
    await page
      .locator(
        `[data-testid="template-card"][data-template-id="${classic.id}"]`,
      )
      .getByRole('button', {
        name: label('presentation', 'templates.actions.edit'),
      })
      .click()
    const save = page.getByTestId('screen-editor-save')
    await expect(save).toBeVisible()

    // A change: the song slide's clock on or off.
    await page
      .getByRole('switch')
      .filter({ hasNot: page.locator('[disabled]') })
      .first()
      .click()
    await save.click()

    await expect
      .poll(async () => (await templates(request)).length)
      .toBe(before.length + 1)
    const after = await templates(request)
    const copy = after.find(
      (template) => !before.some((old) => old.id === template.id),
    ) as Template
    expect(copy.bundledKey).toBeNull()
    expect(
      after.find((template) => template.id === classic.id)?.layouts,
    ).toEqual(classic.layouts)
    await request.delete(`/api/slide-templates/${copy.id}`)
  })

  // CH-370: every file of the media list was a video player of its own, and
  // every slide of the strip a full-size photo: the editor froze.
  test('the editor plays one video at most, keeps small pictures small, and its strip follows an edit', async ({
    page,
    request,
  }) => {
    const theme = await redTemplate(request, `E2E Tpl Light ${Date.now()}`)
    try {
      const webm = fs.readFileSync(WEBM_FIXTURE)
      const video = await uploadMedia(request, webm, 'video/webm', 'a.webm')
      await uploadMedia(request, webm, 'video/webm', 'b.webm')
      // 1500 pixels wide: larger than any small picture may be.
      const photo = await uploadMedia(request, HEAVY_GIF, 'image/gif', 'a.gif')
      const saved = await request.put(`/api/slide-templates/${theme.id}`, {
        data: {
          layouts: {
            ...theme.layouts,
            song: {
              ...theme.layouts.song,
              background: { type: 'video', videoUrl: video.url, opacity: 1 },
            },
            bible: {
              ...theme.layouts.bible,
              background: { type: 'image', imageUrl: photo.url, opacity: 1 },
            },
          },
        },
      })
      expect(saved.ok()).toBe(true)

      await page.goto('/settings/themes')
      await page
        .locator(
          `[data-testid="template-card"][data-template-id="${theme.id}"]`,
        )
        .getByRole('button', {
          name: label('presentation', 'templates.actions.edit'),
        })
        .click()
      await page.getByTestId('screen-editor-tab-slide').click()
      const slide = (type: string) =>
        page.getByTestId(`screen-editor-slide-${type}`)

      // The media list shows a still of each video; only the slide plays one.
      const files = page.getByTestId('background-media-item')
      await expect(files.nth(1)).toBeVisible()
      for (const file of [files.nth(0), files.nth(1)]) {
        await expect(
          file.getByTestId('background-media-still'),
        ).toHaveAttribute('data-ready', 'true')
      }
      await expect(page.locator('video')).toHaveCount(1)

      // A photo in the strip is a small copy of it.
      const still = slide('bible').getByTestId('screen-background-image-still')
      await expect(still).toHaveAttribute('data-ready', 'true')
      expect(
        await still.evaluate((el) => (el as HTMLImageElement).naturalWidth),
      ).toBeLessThanOrEqual(640)

      // An edit shows on its own slide in the strip, and only there.
      await slide('announcement').click()
      const color = page
        .getByTestId('background-editor')
        .locator('input[type="color"]')
      await color.fill('#00ff00')
      const background = (type: string) =>
        slide(type).getByTestId('screen-background')
      await expect(background('announcement')).toHaveCSS(
        'background-color',
        'rgb(0, 255, 0)',
      )
      await expect(background('bible_passage')).toHaveCSS(
        'background-color',
        'rgb(255, 0, 0)',
      )
    } finally {
      await request.delete(`/api/slide-templates/${theme.id}`)
      await deleteUploadedMedia(request)
    }
  })
})
