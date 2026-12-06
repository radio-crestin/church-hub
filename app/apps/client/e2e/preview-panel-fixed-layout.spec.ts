import { expect, type Locator, type Page, test } from '@playwright/test'

/**
 * The preview panel on the song page and in the Control Room keeps the height
 * the page gives it, whatever slide is on screen. Inside it, Previous / Next
 * sit at the bottom, and the screen fills the room above them in its own
 * proportions, centred both ways. Before, the screen and the buttons were
 * centred together, so a tall panel left the buttons floating under the screen
 * with empty space below them.
 */

const SLIDES = [
  '<p>Scurt</p>',
  `<p>${Array.from({ length: 10 }, (_, i) => `Rândul ${i + 1} al unei strofe lungi, cu multe cuvinte`).join('<br>')}</p>`,
  '<p>Al treilea</p>',
]

/** Sub-pixel rounding. */
const ROUNDING_PX = 1.5

interface PreviewPage {
  name: string
  url: (songId: number) => string
  /** The row or column slot the panel sits in; the panel must fill it. */
  sectionTestId: string
  panelTestId: string
  /** `PreviewNavControls` test id prefix. */
  controls: string
  /** The panel's padding plus its 1px border. */
  insetPx: number
}

const PAGES: PreviewPage[] = [
  {
    name: 'song page',
    url: (songId) => `/songs/${songId}`,
    sectionTestId: 'workspace-panel-control',
    panelTestId: 'song-control-panel',
    controls: 'song-control',
    insetPx: 13,
  },
  {
    name: 'Control Room',
    url: () => '/present',
    sectionTestId: 'control-room-panel',
    panelTestId: 'control-room-panel',
    controls: 'control-room',
    insetPx: 17,
  },
]

type Box = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  expect(box, 'element is laid out').not.toBeNull()
  return box as Box
}

const centre = (box: Box) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
})

/** Checks the layout and returns the panel's height. */
async function expectPinnedAndCentred(page: Page, target: PreviewPage) {
  const [section, panel, screenArea, screen, controls] = await Promise.all([
    boxOf(page.getByTestId(target.sectionTestId)),
    boxOf(page.getByTestId(target.panelTestId)),
    boxOf(page.getByTestId('preview-stage-screen')),
    boxOf(page.getByTestId('live-preview')),
    boxOf(page.getByTestId(`${target.controls}-controls`)),
  ])

  expect(Math.abs(panel.height - section.height)).toBeLessThanOrEqual(
    ROUNDING_PX,
  )

  // The buttons sit at the bottom of the panel.
  const gapUnderButtons =
    panel.y + panel.height - (controls.y + controls.height)
  expect(gapUnderButtons).toBeGreaterThanOrEqual(0)
  expect(gapUnderButtons).toBeLessThanOrEqual(target.insetPx + ROUNDING_PX)

  // The screen sits above them, centred in the room it has.
  expect(screen.y + screen.height).toBeLessThanOrEqual(controls.y + ROUNDING_PX)
  expect(Math.abs(centre(screen).x - centre(screenArea).x)).toBeLessThanOrEqual(
    ROUNDING_PX,
  )
  expect(Math.abs(centre(screen).y - centre(screenArea).y)).toBeLessThanOrEqual(
    ROUNDING_PX,
  )

  // As large as fits: it touches the room's sides or its top and bottom.
  expect(screen.width).toBeLessThanOrEqual(screenArea.width + ROUNDING_PX)
  expect(screen.height).toBeLessThanOrEqual(screenArea.height + ROUNDING_PX)
  const fillsWidth = Math.abs(screen.width - screenArea.width) <= ROUNDING_PX
  const fillsHeight = Math.abs(screen.height - screenArea.height) <= ROUNDING_PX
  expect(fillsWidth || fillsHeight).toBe(true)

  return panel.height
}

test.describe('Preview panel layout', () => {
  let songId: number

  test.beforeAll(async ({ request }) => {
    const created = await request.post('/api/songs', {
      data: {
        title: `E2E Preview Layout ${Date.now()}`,
        slides: SLIDES.map((content, sortOrder) => ({ content, sortOrder })),
      },
    })
    expect(created.status()).toBe(201)
    songId = (await created.json()).data.id
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/stop')
    await request.delete(`/api/songs/${songId}`)
  })

  for (const target of PAGES) {
    for (const viewport of [
      { width: 1600, height: 900 },
      // Taller than the screen's proportions: the width limits the screen.
      { width: 1280, height: 1300 },
    ]) {
      test(`${target.name}: buttons stay at the bottom and the panel keeps its height at ${viewport.width}x${viewport.height}`, async ({
        page,
        request,
      }) => {
        await page.setViewportSize(viewport)
        await page.addInitScript(() => {
          window.localStorage.setItem('sidebar-collapsed', 'true')
        })
        await request.post('/api/presentation/temporary-song', {
          data: { songId, slideIndex: 0 },
        })
        await page.goto(target.url(songId))
        const preview = page.getByTestId('live-preview')
        await expect(preview).toContainText('Scurt', { timeout: 15000 })

        const panelHeight = await expectPinnedAndCentred(page, target)

        const next = page.getByTestId(`${target.controls}-next`)
        for (const text of ['Rândul 10', 'Al treilea']) {
          await next.click()
          await expect(preview).toContainText(text)
          const height = await expectPinnedAndCentred(page, target)
          expect(Math.abs(height - panelHeight)).toBeLessThanOrEqual(
            ROUNDING_PX,
          )
        }
      })
    }
  }
})
