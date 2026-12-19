import { devices, expect, test } from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The phone line check end to end in the browser (CH-297): the desk starts
 * it from Mixing › Rooms, a phone with no sign-in opens the page, plays the
 * signal and taps "I'm at the mic", the desk's check listens on that mic's
 * channel, and both sides update live (the phone over server-sent events,
 * the desk over /ws), with no polling.
 */

test.describe('Mixing: the phone signal page', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok()).toBe(true)
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the desk starts a line check, the phone walks it and the desk hears each mic', async ({
    page,
    browser,
    request,
  }) => {
    // Earlier specs on this server may have left checks running: stop them,
    // so the panel opens on its form.
    const running = (
      await (await request.post('/api/mixing/tools/app_signal_sessions')).json()
    ).data as { id: string; status: string }[]
    for (const { id } of running.filter((s) => s.status === 'active')) {
      await request.post('/api/mixing/tools/signal_phone_update', {
        data: { sessionId: id, status: 'cancelled' },
      })
    }

    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-tab-measurement').click()
    await page.getByTestId('line-check-start').click()
    // Newest first.
    const session = page.getByTestId('line-check-session').first()
    await expect(session).toContainText('1')
    await expect(session).toContainText('Kick')

    const [started] = (
      await (await request.post('/api/mixing/tools/app_signal_sessions')).json()
    ).data as { id: string }[]
    expect(started?.id).toMatch(/^[0-9a-f]{24}$/)

    // The phone: no sign-in, a phone screen, the phone's own light theme.
    const phoneContext = await browser.newContext({
      ...devices['Pixel 7'],
      baseURL: lanBaseUrl(),
      colorScheme: 'light',
      storageState: { cookies: [], origins: [] },
    })
    const phone = await phoneContext.newPage()
    try {
      await phone.goto(`/signal/${started?.id}`)
      await expect(phone.getByTestId('signal-label')).toHaveText('Kick')
      await expect(phone.getByTestId('signal-progress')).toContainText('1 / 16')
      await expect(phone.locator('html')).not.toHaveClass(/dark/)

      // The desk's words reach the phone as they are written.
      await request.post('/api/mixing/tools/signal_phone_update', {
        data: { sessionId: started?.id, message: 'Hold it a little closer' },
      })
      await expect(phone.getByTestId('signal-message')).toContainText(
        'Hold it a little closer',
      )

      // The desk listens; the phone plays and says it is at the mic.
      await session.getByTestId('line-check-listen').click()
      await expect(session.getByTestId('line-check-listen')).toBeDisabled()
      const play = phone.getByTestId('signal-play')
      await expect(play).toBeVisible()
      const box = await play.boundingBox()
      expect(box?.width).toBeGreaterThanOrEqual(44)
      await play.tap()
      await phone.getByTestId('signal-at-mic').tap()

      // While the desk listens, the phone shows what the desk hears.
      await expect(phone.getByTestId('signal-level')).toBeVisible()
      await expect(session.getByTestId('line-check-table')).toContainText(
        'Kick',
        {
          timeout: 30_000,
        },
      )
      await expect(phone.getByTestId('signal-message')).not.toContainText(
        'Hold it a little closer',
      )

      await session.getByTestId('line-check-next').click()
      await expect(phone.getByTestId('signal-label')).toHaveText('Snare')

      await session.getByTestId('line-check-end').click()
      await expect(phone.getByTestId('signal-end')).toHaveAttribute(
        'data-reason',
        'done',
      )
    } finally {
      await phoneContext.close()
    }
  })

  for (const { locale, colorScheme, start, done } of [
    {
      locale: 'ro-RO',
      colorScheme: 'dark' as const,
      start: 'Începe',
      done: 'Gata, mulțumim.',
    },
    {
      locale: 'en-US',
      colorScheme: 'light' as const,
      start: 'Start',
      done: 'Done, thank you.',
    },
  ]) {
    test(`the desk's one-button prompt starts the listening from the tap (${locale}, ${colorScheme})`, async ({
      browser,
      request,
    }, testInfo) => {
      const started = await request.post(
        '/api/mixing/tools/signal_phone_start',
        {
          data: {
            title: 'Drum check',
            signal: { kind: 'pink-noise' },
            steps: [{ label: 'Kick', channel: 1 }],
          },
        },
      )
      const { sessionId } = (await started.json()).data as {
        sessionId: string
      }
      const context = await browser.newContext({
        ...devices['Pixel 7'],
        baseURL: lanBaseUrl(),
        locale,
        colorScheme,
        storageState: { cookies: [], origins: [] },
      })
      const phone = await context.newPage()
      try {
        await phone.goto(`/signal/${sessionId}`)
        await expect(phone.getByTestId('signal-label')).toHaveText('Kick')
        const listening = request.post('/api/mixing/tools/input_listen', {
          data: {
            channels: [1],
            seconds: 1,
            startOn: {
              sessionId,
              prompt: 'Hit the kick steadily after tapping the button',
              countdownS: 1,
            },
          },
          timeout: 60_000,
        })
        const prompt = phone.getByTestId('signal-prompt')
        await expect(prompt).toContainText(
          'Hit the kick steadily after tapping the button',
        )
        const button = phone.getByTestId('signal-prompt-start')
        await expect(button).toHaveText(start)
        // A thumb's target, on a phone.
        expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44)
        expect(
          (await phone.getByTestId('signal-prompt-skip').boundingBox())?.height,
        ).toBeGreaterThanOrEqual(44)
        await phone.screenshot({
          path: testInfo.outputPath(`prompt-${locale}-${colorScheme}.png`),
        })
        await button.click()
        await expect(button).toBeDisabled()
        await expect(phone.getByTestId('signal-prompt-status')).toBeVisible()
        await phone.screenshot({
          path: testInfo.outputPath(`listening-${locale}-${colorScheme}.png`),
        })

        const res = await listening
        expect(res.status(), await res.text()).toBe(200)
        expect((await res.json()).data.tappedAtMs).toBeGreaterThan(0)
        await expect(prompt).toBeHidden()
        await expect(phone.getByTestId('signal-message')).toContainText(done)
      } finally {
        await context.close()
        await request.post('/api/mixing/tools/signal_phone_update', {
          data: { sessionId, status: 'cancelled' },
        })
      }
    })
  }

  test('an unknown or expired link says so on the phone', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      ...devices['Pixel 7'],
      baseURL: lanBaseUrl(),
      storageState: { cookies: [], origins: [] },
    })
    const phone = await context.newPage()
    try {
      await phone.goto('/signal/aaaaaaaaaaaaaaaaaaaaaaaa')
      await expect(phone.getByTestId('signal-end')).toHaveAttribute(
        'data-reason',
        'expired',
      )
    } finally {
      await context.close()
    }
  })
})
