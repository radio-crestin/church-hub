import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The Listen button on every strip and mix (practice mixer): it solos that
 * strip alone on the console's phones and shows it pressed, moves to another
 * strip, and puts every solo back when pressed again; a phone's compact
 * strips leave it out. Another app's listen shows here too (the ping). What
 * the listen tool kept shows in Recordings under its own name, tagged Listen.
 */

test.describe.configure({ mode: 'serial' })

async function listening(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/listen')).json()).data as {
    strip: string
  } | null
}

async function activeConsole(request: APIRequestContext) {
  const { consoles } = (
    await (await request.get('/api/mixing/consoles')).json()
  ).data as { consoles: { id: string; active: boolean }[] }
  return consoles.find((c) => c.active)?.id
}

test.describe('Mixing: Listen on the strips', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/listen')
    await request.post('/api/mixing/tools/device_update', {
      data: { deviceId: await activeConsole(request), soloLoop: null },
    })
    await request.post('/api/mixing/disconnect')
  })

  test('a strip and a mix are heard alone on the phones, then every solo goes back', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=mixer')
    const leadVox = page.getByTestId('mixing-strip-ch/13-listen')
    const bus = page.getByTestId('mixing-strip-bus/01-listen')
    await expect(leadVox).toHaveAttribute('aria-pressed', 'false')
    await expect(leadVox).toHaveAccessibleName(
      /Listen to Lead Vox on the phones/,
    )

    await leadVox.click()
    await expect(leadVox).toHaveAttribute('aria-pressed', 'true')
    expect((await listening(request))?.strip).toBe('ch/13')
    const box = await leadVox.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(32)

    await bus.click()
    await expect(bus).toHaveAttribute('aria-pressed', 'true')
    await expect(leadVox).toHaveAttribute('aria-pressed', 'false')
    expect((await listening(request))?.strip).toBe('bus/01')

    await bus.click()
    await expect(bus).toHaveAttribute('aria-pressed', 'false')
    expect(await listening(request)).toBeNull()

    // A listen started elsewhere (an agent, another computer) shows here through the ping.
    await request.post('/api/mixing/listen', { data: { strip: 'ch/02' } })
    await expect(page.getByTestId('mixing-strip-ch/02-listen')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await request.delete('/api/mixing/listen')
    await expect(page.getByTestId('mixing-strip-ch/02-listen')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  test("a phone's compact strips leave Listen out", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-strip-ch/01-mute')).toBeVisible()
    await expect(page.getByTestId('mixing-strip-ch/01-listen')).toHaveCount(0)
  })
  test("the listen tool's take shows in Recordings named after its strip in the person's language, a named one tagged Listen", async ({
    page,
    request,
  }) => {
    // Ch 31-32 is the solo loop, off the main mix; card block 25-32 carries it to USB 31-32.
    await request.post('/api/mixing/tools/osc_set_parameter', {
      data: {
        params: [
          { address: '/ch/31/mix/st', value: 'OFF' },
          { address: '/ch/32/mix/st', value: 'OFF' },
          { address: '/config/routing/CARD/25-32', value: 'AN25-32' },
        ],
        confirm: true,
      },
    })
    await request.post('/api/mixing/tools/device_update', {
      data: {
        deviceId: await activeConsole(request),
        soloLoop: { channels: [31, 32] },
      },
    })
    const take = async (name?: string) => {
      const res = await request.post('/api/mixing/tools/listen', {
        data: { strip: 'ch/13', seconds: 1, name },
      })
      expect(res.status(), await res.text()).toBe(200)
      return (await res.json()).data.recordingId as string
    }
    const unnamed = await take()
    const named = await take('Vocea înainte de EQ')

    await setAppLanguage(page, 'ro')
    await page.goto('/mixing/?view=recordings')
    // In Church Hub's own name, said in Romanian: the name already says Listen, so no tag.
    const own = page.getByTestId(`mixing-recordings-row-${unnamed}`)
    await expect(own).toContainText('Ascultare: Canalul 13')
    await expect(own.getByText('Ascultare', { exact: true })).toHaveCount(0)
    // A name of the person's own: tagged Listen, saying which strip it heard.
    const mine = page.getByTestId(`mixing-recordings-row-${named}`)
    await expect(mine).toContainText('Vocea înainte de EQ')
    const tag = mine.getByText('Ascultare', { exact: true })
    await expect(tag).toBeVisible()
    await expect(tag).toHaveAttribute(
      'data-tooltip',
      'Cum se auzea Canalul 13 în căști, prin bucla de solo',
    )
    for (const recordingId of [unnamed, named]) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
  })
})
