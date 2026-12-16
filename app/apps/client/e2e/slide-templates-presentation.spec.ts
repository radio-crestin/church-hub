import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * CH-184: a presentation picks one template for all its slides, an item may
 * have its own, and a topic's verse loop its own. The projector (it follows
 * presentations) draws them with it; the stage monitor keeps its own design.
 */

const RED = 'rgb(255, 0, 0)'
const BLUE = 'rgb(0, 0, 255)'

interface Template {
  id: number
  bundledKey: string | null
  layouts: Record<string, Record<string, unknown>>
}

/** A copy of Classic whose every slide kind has this background colour. */
async function colourTemplate(
  request: APIRequestContext,
  name: string,
  color: string,
): Promise<number> {
  const all = (await (await request.get('/api/slide-templates')).json())
    .data as Template[]
  const classic = all.find((t) => t.bundledKey === 'classic') as Template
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
      { ...layout, background: { type: 'color', color, opacity: 1 } },
    ]),
  )
  expect(
    (
      await request.put(`/api/slide-templates/${copy.id}`, {
        data: { layouts },
      })
    ).ok(),
  ).toBe(true)
  return copy.id
}

/** The background colour of a presentation's own theme (a copy, its own). */
async function ownThemeColour(
  request: APIRequestContext,
  scheduleId: number,
): Promise<string | null> {
  const schedule = (
    await (await request.get(`/api/schedules/${scheduleId}`)).json()
  ).data as { templateId: number | null }
  if (schedule.templateId === null) return null
  const own = (
    await (
      await request.get(`/api/slide-templates/${schedule.templateId}`)
    ).json()
  ).data as Template & { scheduleId: number | null }
  if (own.scheduleId !== scheduleId) return 'not its own'
  return (own.layouts.song?.background as { color?: string })?.color ?? null
}

async function createScreen(
  request: APIRequestContext,
  name: string,
  type: 'primary' | 'stage',
): Promise<number> {
  const res = await request.post('/api/screens', { data: { name, type } })
  expect(res.ok()).toBe(true)
  return (await res.json()).data.id
}

/** Whether the display draws a background of this colour. */
function drawsColour(display: Page, colour: string) {
  return display.evaluate(
    (c) =>
      [...document.querySelectorAll('div')].some(
        (el) => getComputedStyle(el).backgroundColor === c,
      ),
    colour,
  )
}

test.describe('Templates in presentations', () => {
  test.afterEach(async ({ request }) => {
    await request.post('/api/schedules/automation/stop')
    await request.post('/api/presentation/clear-temporary')
  })

  test('a presentation and one of its items draw with their templates', async ({
    page,
    context,
    request,
  }) => {
    const name = `E2E Tpl Presentation ${Date.now()}`
    const red = await colourTemplate(request, `${name} red`, '#ff0000')
    const blue = await colourTemplate(request, `${name} blue`, '#0000ff')
    const projector = await createScreen(
      request,
      `${name} projector`,
      'primary',
    )
    const stage = await createScreen(request, `${name} stage`, 'stage')
    const schedule = (
      await (
        await request.post('/api/schedules', { data: { title: name } })
      ).json()
    ).data as { id: number }
    const itemIds: number[] = []
    for (const text of ['Bun venit!', 'Anunțuri']) {
      const item = await request.post(`/api/schedules/${schedule.id}/items`, {
        data: { slideType: 'announcement', slideContent: `<p>${text}</p>` },
      })
      itemIds.push((await item.json()).data.id)
    }

    try {
      // One choice in the presentation's header.
      await page.goto(`/schedules/${schedule.id}`)
      await page.getByTestId('schedule-template-picker').click()
      await page.getByTestId(`template-choice-${red}`).click()
      // The presentation gets its own copy of it.
      await expect
        .poll(() => ownThemeColour(request, schedule.id))
        .toBe('#ff0000')

      // The second item gets its own, from the chip beside it.
      await page.getByTestId(`schedule-item-template-${itemIds[1]}`).click()
      await page.getByTestId(`template-choice-${blue}`).click()
      await expect
        .poll(async () => {
          const items = (
            await (await request.get(`/api/schedules/${schedule.id}`)).json()
          ).data.items as { id: number; templateId: number | null }[]
          return items.find((item) => item.id === itemIds[1])?.templateId
        })
        .toBe(blue)

      const projectorPage = await context.newPage()
      await projectorPage.goto(`/screen/${projector}`)
      const stagePage = await context.newPage()
      await stagePage.goto(`/screen/${stage}`)

      // First item: the presentation's template, on the projector only.
      expect(
        (await request.post(`/api/schedules/${schedule.id}/run`)).ok(),
      ).toBe(true)
      await expect.poll(() => drawsColour(projectorPage, RED)).toBe(true)
      await expect(stagePage.getByText('Bun venit!').last()).toBeVisible()
      expect(await drawsColour(stagePage, RED)).toBe(false)

      // Second item, as its row presents it: its own template.
      await request.post('/api/schedules/automation/stop')
      await request.post('/api/presentation/temporary-announcement', {
        data: {
          content: '<p>Anunțuri</p>',
          scheduleId: schedule.id,
          scheduleItemIndex: 1,
        },
      })
      await expect.poll(() => drawsColour(projectorPage, BLUE)).toBe(true)

      // A projector that doesn't follow presentations keeps its own design.
      await request.post('/api/screens', {
        data: {
          id: projector,
          name: `${name} projector`,
          type: 'primary',
          followsPresentation: false,
        },
      })
      await expect.poll(() => drawsColour(projectorPage, BLUE)).toBe(false)
    } finally {
      await request.delete(`/api/schedules/${schedule.id}`)
      await request.delete(`/api/screens/${projector}`)
      await request.delete(`/api/screens/${stage}`)
      await request.delete(`/api/slide-templates/${red}`)
      await request.delete(`/api/slide-templates/${blue}`)
    }
  })
})
