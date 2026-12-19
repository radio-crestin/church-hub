import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { clearStage } from './helpers/clear-stage'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Settings › Console setup (CH-291): an agent plans the whole console from the
 * stage and asks to apply it; the person finds it waiting, reads the changes
 * strip by strip (the risky ones first, values in plain words), applies it
 * in one step and undoes it.
 */

/** A whole setup's writes (hundreds of values on the practice mixer), each read back. */
const WRITE_TIMEOUT = 30_000

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

test.describe('Mixing setup: the console setup review', () => {
  test.describe.configure({ mode: 'serial' })
  const micIds: string[] = []

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    // A singer left on the stage turns the plan into a re-patch: no ch/21 row.
    await clearStage(request)
    const mic = await tool<{ id: string }>(request, 'room_set_mic', {
      name: `Review vox ${Date.now()}`,
      profileId: 'shure-sm58',
      input: { channel: 21 },
    })
    micIds.push(mic.id)
  })

  test.afterAll(async ({ request }) => {
    for (const micId of micIds)
      await request.post('/api/mixing/tools/room_remove_mic', {
        data: { micId },
      })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test("an agent's plan waits for the person, who reviews, applies and undoes it", async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    const res = await request.get('/api/mixing/agents/connection')
    const { token } = (await res.json()).data as { token: string }
    const agent = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: {
        Authorization: `Bearer ${token}`,
        'X-Church-Hub-Agent': 'claude-code',
      },
    })
    let setupId = ''
    try {
      setupId = (
        await tool<{ setupId: string }>(agent, 'console_setup_plan', {
          processing: 'replace',
        })
      ).setupId
      await tool(agent, 'console_setup_apply', { setupId })
    } finally {
      await agent.dispose()
    }
    const saved = await tool<{
      diff: { count: number; groups: { strip: string }[] }
      risks: Record<string, string[]>
    }>(request, 'console_setup_get', { setupId })

    await page.goto('/mixing?view=settings&section=console-setup')
    const status = page.getByTestId('mixing-console-setup-status')
    await expect(status).toHaveAttribute('data-status', 'awaiting-approval')
    await expect(status).toContainText('asks to apply this setup')

    // The changes: one row per strip, the risky strips first.
    const rows = page.locator('[data-testid^="mixing-console-setup-strip-"]')
    await expect(rows).toHaveCount(saved.diff.groups.length)
    const risky = Object.keys(saved.risks)
    if (risky.length > 0)
      await expect(rows.first()).toHaveAttribute(
        'data-testid',
        `mixing-console-setup-strip-${risky[0]}`,
      )
    const strip = page.getByTestId('mixing-console-setup-strip-ch/21')
    await strip.locator('summary').click()
    await expect(strip).toContainText('→')
    await expect(strip).not.toContainText('%0')

    await page.getByTestId('mixing-console-setup-view-layout').click()
    await expect(page.getByTestId('mixing-console-setup-layout')).toBeVisible()

    const apply = page.getByTestId('mixing-console-setup-apply')
    await expect(apply).toHaveText(`Apply ${saved.diff.count} changes`)
    await apply.click()
    // The console core writes each value and reads it back, one by one: a
    // whole setup takes seconds, while the line says what is being written.
    await expect(status).toContainText('reading each one back')
    await expect(status).toHaveAttribute('data-status', 'applied', {
      timeout: WRITE_TIMEOUT,
    })
    await expect(status).toContainText('parameters written')

    await page.getByTestId('mixing-console-setup-undo').click()
    await expect(status).toHaveAttribute('data-status', 'undone', {
      timeout: WRITE_TIMEOUT,
    })
    const undone = await tool<{ status: string }>(
      request,
      'console_setup_get',
      { setupId },
    )
    expect(undone.status).toBe('undone')
  })
  test('on a phone the plan and its review fit the screen, with 44 px targets', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=settings&section=console-setup')
    const plan = page.getByTestId('mixing-console-setup-plan')
    expect((await plan.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await plan.click()
    const status = page.getByTestId('mixing-console-setup-status')
    await expect(status).toHaveAttribute('data-status', 'proposed')
    const apply = page.getByTestId('mixing-console-setup-apply')
    expect((await apply.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    const strip = page.getByTestId('mixing-console-setup-strip-ch/21')
    await strip.locator('summary').click()
    for (const box of [
      await strip.boundingBox(),
      await page.getByTestId('mixing-console-setup').boundingBox(),
    ])
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390)
  })
})
