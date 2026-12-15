import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * CH-184, review: templates are themes, edited like a PowerPoint
 * presentation (every slide type as a slide, and a Design tab that changes
 * every slide at once); each presentation has its own theme, changed for it only.
 */

interface Template {
  id: number
  bundledKey: string | null
  scheduleId: number | null
  layouts: Record<
    string,
    {
      mainText?: { style: { color: string } }
      contentText?: { style: { color: string } }
    }
  >
}

async function bundled(request: APIRequestContext, key: string) {
  const all = (await (await request.get('/api/slide-templates')).json())
    .data as Template[]
  return all.find((template) => template.bundledKey === key) as Template
}

async function template(request: APIRequestContext, id: number) {
  const response = await request.get(`/api/slide-templates/${id}`)
  return response.ok() ? ((await response.json()).data as Template) : null
}

async function createSchedule(request: APIRequestContext, title: string) {
  const response = await request.post('/api/schedules', { data: { title } })
  return (await response.json()).data.id as number
}

async function scheduleThemeId(request: APIRequestContext, id: number) {
  return (await (await request.get(`/api/schedules/${id}`)).json()).data
    .templateId as number | null
}

test.describe('Themes', () => {
  test('the built-in themes draw on their own photos and videos; a presentation has its own theme, and its Design changes every slide of it only', async ({
    page,
    request,
  }) => {
    await test.step('the built-in themes draw on their own photos and videos', async () => {
      const sunrise = await bundled(request, 'photo_mountain_sunrise')
      const background = (
        sunrise.layouts.song as unknown as {
          background: { type: string; imageUrl: string }
        }
      ).background
      expect(background.type).toBe('image')
      const photo = await request.get(background.imageUrl)
      expect(photo.status()).toBe(200)
      expect(photo.headers()['content-type']).toBe('image/jpeg')

      const ocean = await bundled(request, 'video_ocean_horizon')
      const video = (
        ocean.layouts.bible as unknown as { background: { videoUrl: string } }
      ).background.videoUrl
      // WebKit plays a video only from byte ranges.
      const range = await request.get(video, {
        headers: { Range: 'bytes=0-99' },
      })
      expect(range.status()).toBe(206)
      expect(range.headers()['content-type']).toBe('video/mp4')

      // Only the folder's own files.
      expect(
        (
          await request.get('/api/media/theme-backgrounds/..%2Fdefault.json')
        ).status(),
      ).toBe(400)
    })

    const title = `E2E Own Theme ${Date.now()}`
    const scheduleId = await createSchedule(request, title)
    const classic = await bundled(request, 'classic')
    try {
      // Choosing a theme gives the presentation its own copy of it.
      expect(
        (
          await request.put(`/api/schedules/${scheduleId}/template`, {
            data: { templateId: classic.id },
          })
        ).ok(),
      ).toBe(true)
      const ownId = (await scheduleThemeId(request, scheduleId)) as number
      expect(ownId).not.toBe(classic.id)
      expect((await template(request, ownId))?.scheduleId).toBe(scheduleId)
      // Not among the shared themes.
      const shared = (await (await request.get('/api/slide-templates')).json())
        .data as Template[]
      expect(shared.some((theme) => theme.id === ownId)).toBe(false)
      // An item can't borrow another presentation's own theme.
      const item = await request.post(`/api/schedules/${scheduleId}/items`, {
        data: { slideType: 'announcement', slideContent: '<p>Bun venit</p>' },
      })
      const itemId = (await item.json()).data.id as number
      expect(
        (
          await request.put(
            `/api/schedules/${scheduleId}/items/${itemId}/template`,
            { data: { templateId: ownId } },
          )
        ).status(),
      ).toBeGreaterThanOrEqual(400)

      // Edit theme → Design: the text colour of every slide, saved.
      await page.goto(`/schedules/${scheduleId}`)
      await page.getByTestId('schedule-edit-theme').click()
      await page.getByTestId('screen-editor-tab-design').click()
      await page
        .getByTestId('theme-design-text-color')
        .evaluate((input: HTMLInputElement) => {
          const setValue = Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'value',
          )?.set
          setValue?.call(input, '#ff8800')
          input.dispatchEvent(new Event('input', { bubbles: true }))
        })
      await page.getByTestId('screen-editor-save').click()
      await expect
        .poll(async () => {
          const own = await template(request, ownId)
          return [
            own?.layouts.song?.mainText?.style.color,
            own?.layouts.announcement?.mainText?.style.color,
            own?.layouts.bible?.contentText?.style.color,
          ]
        })
        .toEqual(['#ff8800', '#ff8800', '#ff8800'])
      // The built-in theme it came from is as it was.
      expect(
        (await template(request, classic.id))?.layouts.song?.mainText?.style
          .color,
      ).not.toBe('#ff8800')

      // Its own theme goes with it.
      await request.delete(`/api/schedules/${scheduleId}`)
      expect(await template(request, ownId)).toBeNull()
    } finally {
      await request.delete(`/api/schedules/${scheduleId}`)
    }
  })
})
