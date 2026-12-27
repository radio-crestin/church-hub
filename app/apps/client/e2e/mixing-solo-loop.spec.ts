import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openMixerSettings } from './helpers/open-mixer-settings'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Settings › Mixing › Devices › Solo loop (practice mixer): choosing the channels the
 * phones come back on saves the loop on the console, the card says what is
 * unsafe in words, "Make it safe" fixes it in one change, and then it says
 * where Listen hears it.
 */

test.describe.configure({ mode: 'serial' })

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number }[],
) {
  const res = await request.post('/api/mixing/tools/osc_set_parameter', {
    data: { params, confirm: true },
  })
  expect(res.status(), await res.text()).toBe(200)
}

async function activeConsoleId(request: APIRequestContext) {
  const { consoles } = (
    await (await request.get('/api/mixing/consoles')).json()
  ).data as { consoles: { id: string; active: boolean }[] }
  return consoles.find((c) => c.active)?.id ?? ''
}

test.describe('Mixing: the solo loop card', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/tools/device_update', {
      data: { deviceId: await activeConsoleId(request), soloLoop: null },
    })
    // Ch 31 left on the main; the card block 25-32 carries the loop's sockets to USB 31-32.
    await set(request, [
      { address: '/ch/31/mix/st', value: 'ON' },
      { address: '/ch/31/mix/on', value: 'OFF' },
      { address: '/ch/32/mix/on', value: 'OFF' },
      { address: '/ch/32/mix/st', value: 'OFF' },
      { address: '/config/routing/CARD/25-32', value: 'AN25-32' },
    ])
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/device_update', {
      data: { deviceId: await activeConsoleId(request), soloLoop: null },
    })
    await request.post('/api/mixing/disconnect')
  })

  test('choosing the loop, seeing what is unsafe, and making it safe', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await openMixerSettings(page)
    const card = page.getByTestId('mixing-solo-loop')
    await expect(card).toContainText('Solo loop')
    await card.getByTestId('mixing-solo-loop-left').selectOption('31')
    await expect
      .poll(async () => {
        const { consoles } = (
          await (await request.get('/api/mixing/consoles')).json()
        ).data as { consoles: { active: boolean; soloLoop?: unknown }[] }
        return consoles.find((c) => c.active)?.soloLoop
      })
      .toEqual({ channels: [31] })
    await card.getByTestId('mixing-solo-loop-right').selectOption('32')

    const problems = card.getByTestId('mixing-solo-loop-problems')
    await expect(problems).toContainText(
      'Ch 31 is on the main mix: the phones feed back into themselves.',
    )
    await expect(problems.locator('[data-severity="danger"]')).toHaveCount(1)

    await card.getByTestId('mixing-solo-loop-fix').click()
    await expect(problems).toHaveCount(0)
    await expect(card.getByTestId('mixing-solo-loop-status')).toContainText(
      'Safe. Listen hears it on USB 31, 32.',
    )
    // The fix is one change in the log, undoable.
    const { changes } = (
      await (await request.get('/api/mixing/changes?limit=1')).json()
    ).data as { changes: { change: unknown; status: string }[] }
    expect(changes[0]).toMatchObject({
      change: { target: { kind: 'channel', number: 31 }, param: 'mix/st' },
      status: 'applied',
    })
  })
})
