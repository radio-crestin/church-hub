import { type APIRequestContext, expect, test } from '@playwright/test'

import { countdownConfig, turnCountdown } from './helpers/countdown'
import { ExtraServer } from './helpers/extra-server'

/**
 * A presentation that starts by itself on set days (T-407): at its time, or
 * right away when the computer is turned on later; never under the hands of
 * who sets it, over something on the screens, or past its countdown's end.
 */

const MINUTE = 60_000
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const server = new ExtraServer()

test.afterAll(() => server.dispose())

/** "HH:MM" on this computer, some minutes from now. */
function clock(minutes: number): string {
  const at = new Date(Date.now() + minutes * MINUTE)
  return [at.getHours(), at.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

async function save(
  api: APIRequestContext,
  presentation: { id?: number; title: string },
  automation: Record<string, unknown>,
): Promise<number> {
  const res = await api.post('/api/schedules', {
    data: { ...presentation, automation },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
  return (await res.json()).data.id
}

/** A presentation of one slide, starting every day from a time. */
async function startingFrom(
  api: APIRequestContext,
  title: string,
  from: string,
): Promise<number> {
  const id = await save(api, { title }, { autoplaySeconds: 60 })
  const slide = await api.post(`/api/schedules/${id}/items`, {
    data: { slideType: 'announcement', slideContent: `<p>${title}</p>` },
  })
  expect(slide.ok()).toBeTruthy()
  return save(api, { id, title }, { startOnDays: { days: EVERY_DAY, from } })
}

const running = async (api: APIRequestContext) =>
  (await (await api.get('/api/schedules/automation')).json()).data.scheduleId

test('a presentation starts by itself on its days, and right away on a computer turned on later', async () => {
  test.slow()
  await server.start()
  let api = await server.adminRequest()
  await turnCountdown(api, true)

  const late = await startingFrom(api, 'Countdown over', clock(-10))
  const added = await api.post(`/api/schedules/${late}/items`, {
    data: {
      media: {
        itemType: 'countdown',
        itemConfig: countdownConfig({ until: 'time', time: clock(-1) }),
      },
    },
  })
  const countdownId = (await added.json()).data.id as number
  const second = await startingFrom(api, 'Already past', clock(-10))
  const first = await startingFrom(api, 'Next minute', clock(1))

  await test.step('days that do not fit are refused', async () => {
    for (const startOnDays of [
      { days: [], from: '09:30' },
      { days: [7], from: '09:30' },
      { days: [0], from: '9.30' },
    ]) {
      const res = await api.post('/api/schedules', {
        data: { id: first, title: 'Next minute', automation: { startOnDays } },
      })
      expect(res.ok()).toBe(false)
    }
  })

  await test.step('at its time it starts; one set after its time waits for the next day', async () => {
    expect(await running(api)).toBeUndefined()
    await expect.poll(() => running(api), { timeout: 75_000 }).toBe(first)
  })

  const restart = async (stop = () => server.stop()) => {
    await api.dispose()
    await stop()
    await server.start()
    api = await server.adminRequest()
  }

  await test.step('after a crash nothing starts by itself: its slide is offered', async () => {
    await restart(() => server.crash())
    await expect
      .poll(() => server.log)
      .toContain(`Presentation ${first} not started: a slide waits to go back`)
    expect(server.log).not.toContain('started by its day and time')
    expect(await running(api)).toBeUndefined()
  })

  await test.step('turned on later, it starts right away; not over the first, nor past its countdown', async () => {
    await restart()
    await expect.poll(() => running(api)).toBe(second)
    await expect
      .poll(() => server.log)
      .toContain(`Presentation ${first} not started: the screens are in use`)
    expect(server.log).not.toContain(`Presentation ${late} `)
    expect(await running(api)).toBe(second)
  })

  await test.step('its countdown moved to a later time does not start it either', async () => {
    const moved = await api.put(
      `/api/schedules/${late}/items/${countdownId}/config`,
      {
        data: {
          itemConfig: countdownConfig({ until: 'time', time: clock(30) }),
        },
      },
    )
    expect(moved.ok()).toBe(true)
    // Longer than between two looks at what is due.
    await new Promise((resolve) => setTimeout(resolve, 6000))
    expect(server.log).not.toContain(`Presentation ${late} `)
  })

  await test.step('turned off, nothing starts by itself', async () => {
    for (const id of [late, second, first]) {
      await save(api, { id, title: 'Off' }, { startOnDays: null })
    }
    await save(
      api,
      { id: late, title: 'With the app' },
      {
        startOnAppStart: true,
      },
    )
    await restart()
    await expect.poll(() => running(api)).toBe(late)
    expect(server.log).not.toContain('by its day and time')
  })
  await api.dispose()
})
