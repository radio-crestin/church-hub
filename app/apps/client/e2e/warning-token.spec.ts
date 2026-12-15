import { expect, type Page, test } from '@playwright/test'

/**
 * Warnings have their own colour (DESIGN.md: orange), apart from the key's
 * gold, a bookmark's yellow and the live red. A song with no slides in a
 * presentation is outlined and marked with it, and in both themes it reads
 * at 3:1 or more on the panel (icons and outlines) and 4.5:1 for text.
 */

test.use({ viewport: { width: 1440, height: 900 } })

function luminance([r, g, b]: number[]) {
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: number[], b: number[]) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** The theme's resolved colours, as [r, g, b]. */
async function themeColours(page: Page, dark: boolean) {
  return page.evaluate((isDark) => {
    document.documentElement.classList.toggle('dark', isDark)
    const read = (name: string) => {
      const probe = document.createElement('div')
      probe.style.color = `var(${name})`
      document.body.append(probe)
      const rgb = getComputedStyle(probe).color.match(/\d+/g)?.map(Number)
      probe.remove()
      return rgb?.slice(0, 3) ?? []
    }
    return {
      warning: read('--ch-warning'),
      panel: read('--ch-panel'),
      key: read('--ch-key'),
      bookmark: read('--ch-bookmark'),
      live: read('--ch-live'),
    }
  }, dark)
}

test('a warning wears the warning colour, readable and apart from key, bookmark and live', async ({
  page,
  request,
}) => {
  const song = await request.post('/api/songs', {
    data: { title: `E2E Empty song ${Date.now()}`, slides: [] },
  })
  const songId: number = (await song.json()).data.id
  const program = await request.post('/api/schedules', {
    data: { title: `E2E Warning ${Date.now()}` },
  })
  const programId: number = (await program.json()).data.id
  await request.post(`/api/schedules/${programId}/items`, {
    data: { songId },
  })
  try {
    await page.goto(`/schedules/${programId}`)
    const row = page.getByTestId('schedule-item')
    await expect(row).toBeVisible()

    for (const dark of [false, true]) {
      const colours = await themeColours(page, dark)
      const borderColour = await row.evaluate(
        (el) => getComputedStyle(el).borderTopColor,
      )
      expect(borderColour.match(/\d+/g)?.slice(0, 3).map(Number)).toEqual(
        colours.warning,
      )
      expect(contrast(colours.warning, colours.panel)).toBeGreaterThanOrEqual(
        4.5,
      )
      for (const other of [colours.key, colours.bookmark, colours.live]) {
        expect(colours.warning).not.toEqual(other)
      }
    }
  } finally {
    await request.delete(`/api/schedules/${programId}`)
    await request.delete(`/api/songs/${songId}`)
  }
})
