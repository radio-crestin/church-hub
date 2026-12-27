import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  countdownConfig,
  forgetCountdownSetting,
  leaveSeconds,
  shownContent,
  turnCountdown,
} from './helpers/countdown'

/**
 * The countdown before the service (T-407), as the church's computer runs it:
 * off until someone turns it on, on its own or in a presentation, as a slide
 * or over the next ones, and what was chosen for its zero happens once.
 */

const MINUTE = 60_000

test.afterEach(async ({ request }) => {
  await request.post('/api/schedules/automation/stop')
  await request.post('/api/presentation/clear-temporary')
  await forgetCountdownSetting(request)
})

async function createPresentation(
  request: APIRequestContext,
  automation: Record<string, unknown> = {},
): Promise<number> {
  const res = await request.post('/api/schedules', {
    data: {
      title: `E2E Countdown ${Date.now()}`,
      automation: { autoplayByText: false, ...automation },
    },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()).data.id
}

async function addItem(
  request: APIRequestContext,
  scheduleId: number,
  data: Record<string, unknown>,
): Promise<{ id: number; skipped: boolean }> {
  const res = await request.post(`/api/schedules/${scheduleId}/items`, { data })
  expect(res.status(), await res.text()).toBe(201)
  return (await res.json()).data
}

const addCountdown = (
  request: APIRequestContext,
  scheduleId: number,
  change: Record<string, unknown> = {},
) =>
  addItem(request, scheduleId, {
    media: { itemType: 'countdown', itemConfig: countdownConfig(change) },
  })

const addSlide = (
  request: APIRequestContext,
  scheduleId: number,
  text: string,
) =>
  addItem(request, scheduleId, {
    slideType: 'announcement',
    slideContent: `<p>${text}</p>`,
  })

const show = (
  request: APIRequestContext,
  change: Record<string, unknown> = {},
) =>
  request.post('/api/countdown', { data: { config: countdownConfig(change) } })

const change = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.patch('/api/countdown', { data })

const shownText = async (request: APIRequestContext) =>
  (await shownContent(request)).content?.data.content

async function run(request: APIRequestContext, scheduleId: number) {
  const res = await request.post(`/api/schedules/${scheduleId}/run`)
  expect(res.ok(), await res.text()).toBeTruthy()
}

const isRunning = async (request: APIRequestContext) =>
  (await (await request.get('/api/schedules/automation')).json()).data.running

/** "HH:MM" of a moment, on this computer. */
function timeOfDay(moment: number): string {
  const at = new Date(moment)
  return [at.getHours(), at.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

test('off until it is turned on: not shown, and left out of a presentation', async ({
  request,
}) => {
  expect((await show(request)).status()).toBe(409)
  expect((await shownContent(request)).content?.countdown ?? null).toBeNull()

  const id = await createPresentation(request)
  const item = await addCountdown(request, id)
  expect(item.skipped).toBe(true)
  await addSlide(request, id, 'First slide')
  await run(request, id)
  const { content } = await shownContent(request)
  expect(content?.data.content).toBe('<p>First slide</p>')
  expect(content?.countdown ?? null).toBeNull()

  // Turned on, the same presentation starts with it.
  await turnCountdown(request, true)
  await run(request, id)
  expect((await shownContent(request)).content?.countdown?.itemId).toBe(item.id)

  // Turned off again, it is gone from the screens at once.
  await turnCountdown(request, false)
  expect((await shownContent(request)).content).toBeNull()
})

test('on its own: paused, moved by a minute, changed and stopped', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const before = Date.now()
  expect((await show(request)).status()).toBe(200)
  const first = (await shownContent(request)).content!.countdown!
  expect(first.endsAt).toBeGreaterThanOrEqual(before + 10 * MINUTE)
  expect(first.endsAt).toBeLessThan(before + 10 * MINUTE + 2000)

  await change(request, { addSeconds: 60 })
  const moved = (await shownContent(request)).content!.countdown!
  expect(moved.endsAt - first.endsAt).toBe(MINUTE)

  await change(request, { paused: true })
  await change(request, { addSeconds: -60 })
  const paused = (await shownContent(request)).content!.countdown!
  expect(paused.pausedMs! / MINUTE).toBeCloseTo(10, 0)
  await change(request, { paused: false })
  const resumed = (await shownContent(request)).content!.countdown!
  expect(resumed.pausedMs).toBeNull()
  expect(resumed.endsAt - Date.now()).toBeLessThanOrEqual(paused.pausedMs!)

  // Other words keep the time; another time starts it again.
  await change(request, { config: countdownConfig({ title: 'Soon' }) })
  const reworded = (await shownContent(request)).content!.countdown!
  expect(reworded.config.title).toBe('Soon')
  expect(reworded.endsAt).toBe(resumed.endsAt)
  const time = timeOfDay(Date.now() + 90 * MINUTE)
  await change(request, { config: countdownConfig({ until: 'time', time }) })
  const retimed = (await shownContent(request)).content!.countdown!
  expect(timeOfDay(retimed.endsAt)).toBe(time)
  expect(retimed.endsAt - Date.now()).toBeGreaterThan(88 * MINUTE)

  expect((await request.delete('/api/countdown')).ok()).toBeTruthy()
  expect((await shownContent(request)).content).toBeNull()
  expect((await change(request, { paused: true })).status()).toBe(404)
})

test('settings that do not fit are refused', async ({ request }) => {
  await turnCountdown(request, true)
  for (const wrong of [
    { until: 'time', time: '25:00' },
    { until: 'minutes', minutes: 0 },
    { place: 'nowhere' },
    { size: 200 },
    { atZero: 'explode' },
  ]) {
    expect((await show(request, wrong)).status(), JSON.stringify(wrong)).toBe(
      400,
    )
  }
  await show(request)
  expect((await change(request, { addSeconds: 'x' })).status()).toBe(400)
})

test('at zero the message comes once, and never over something put up meanwhile', async ({
  request,
}) => {
  await turnCountdown(request, true)
  await show(request, { message: 'Welcome <all>!\nGood to see you' })
  await leaveSeconds(request, 1)
  await expect
    .poll(() => shownText(request))
    .toBe('<p>Welcome &lt;all&gt;!<br>Good to see you</p>')
  expect((await shownContent(request)).content?.countdown?.ended).toBe('zero')

  // Another one, but the operator shows something else before its zero.
  await show(request)
  await leaveSeconds(request, 1.5)
  await request.post('/api/presentation/temporary-announcement', {
    data: { content: '<p>From the operator</p>' },
  })
  // Past its zero: nothing may take its place.
  await new Promise((resolve) => setTimeout(resolve, 2500))
  expect(await shownText(request)).toBe('<p>From the operator</p>')
})

test('hidden at zero, it waits for the screens to be shown again', async ({
  request,
}) => {
  await turnCountdown(request, true)
  await show(request, { atZero: 'clear' })
  await leaveSeconds(request, 1)
  await request.post('/api/presentation/clear')
  // Past its zero: it may not end while the screens are hidden.
  await new Promise((resolve) => setTimeout(resolve, 1500))
  expect((await shownContent(request)).content?.countdown?.ended).toBeNull()
  await request.post('/api/presentation/show')
  await expect
    .poll(async () => (await shownContent(request)).content)
    .toBeNull()
})

test('over the next slides: they go round under it until zero, then its message', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const id = await createPresentation(request, { autoplaySeconds: 1 })
  await addSlide(request, id, 'Before')
  const item = await addCountdown(request, id, { display: 'over' })
  await addSlide(request, id, 'One')
  await addSlide(request, id, 'Two')

  await run(request, id)
  expect((await shownContent(request)).content?.countdown ?? null).toBeNull()

  // It comes with the first slide after it, and keeps its time on the next.
  await expect.poll(() => shownText(request)).toBe('<p>One</p>')
  const first = (await shownContent(request)).content!.countdown!
  expect(first.itemId).toBe(item.id)
  await expect.poll(() => shownText(request)).toBe('<p>Two</p>')
  expect((await shownContent(request)).content!.countdown!.endsAt).toBe(
    first.endsAt,
  )

  // This presentation does not repeat: only the slides under it go round.
  await expect.poll(() => shownText(request)).toBe('<p>One</p>')
  expect((await shownContent(request)).content!.countdown!.endsAt).toBe(
    first.endsAt,
  )

  await leaveSeconds(request, 1)
  await expect.poll(() => shownText(request)).toBe('<p>Welcome!</p>')
  expect(await isRunning(request)).toBe(false)
})

test('over the slides, taken away at zero or stopped, it does not come back', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const id = await createPresentation(request, {
    autoplaySeconds: 1,
    loop: true,
  })
  await addCountdown(request, id, { display: 'over', atZero: 'continue' })
  await addSlide(request, id, 'One')
  await addSlide(request, id, 'Two')
  const ended = async () =>
    (await shownContent(request)).content?.countdown?.ended

  await run(request, id)
  await leaveSeconds(request, 0.5)
  await expect.poll(ended).toBe('zero')
  for (const text of ['<p>Two</p>', '<p>One</p>', '<p>Two</p>']) {
    await expect.poll(() => shownText(request)).toBe(text)
    expect(await ended()).toBe('zero')
  }

  // Started again it counts again; stopped, the slides go on without it.
  await run(request, id)
  expect(await ended()).toBeNull()
  await request.delete('/api/countdown')
  await expect.poll(() => shownText(request)).toBe('<p>Two</p>')
  expect(await ended()).toBe('stopped')
  expect(await isRunning(request)).toBe(true)
})

test('a slide of its own holds the presentation until zero, then goes on', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const id = await createPresentation(request, { autoplaySeconds: 1 })
  await addCountdown(request, id, { atZero: 'continue' })
  await addSlide(request, id, 'After')

  await run(request, id)
  // Twice the time a slide of this presentation stays up: it may not move on.
  await new Promise((resolve) => setTimeout(resolve, 2000))
  expect((await shownContent(request)).content?.countdown?.ended).toBeNull()
  await leaveSeconds(request, 0.5)
  await expect.poll(() => shownText(request)).toBe('<p>After</p>')

  // Shown by hand, without running by itself, it goes on too.
  const manual = await createPresentation(request)
  await addCountdown(request, manual, { atZero: 'continue' })
  await addSlide(request, manual, 'By hand')
  await run(request, manual)
  await leaveSeconds(request, 0.5)
  await expect.poll(() => shownText(request)).toBe('<p>By hand</p>')
})

test('a time already past goes straight to its zero, and is not shown over slides', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const time = timeOfDay(Date.now() - 10 * MINUTE)
  await show(request, { until: 'time', time })
  await expect.poll(() => shownText(request)).toBe('<p>Welcome!</p>')

  const id = await createPresentation(request)
  await addCountdown(request, id, { until: 'time', time, display: 'over' })
  await addSlide(request, id, 'Late')
  await run(request, id)
  // It may not end late and move the slide: longer than a zero takes to act.
  await new Promise((resolve) => setTimeout(resolve, 500))
  const { content } = await shownContent(request)
  expect(content?.data.content).toBe('<p>Late</p>')
  expect(content?.countdown?.ended).not.toBeNull()
})

test('something else shown for a moment does not start the minutes again', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const id = await createPresentation(request)
  await addCountdown(request, id, { display: 'over' })
  await addSlide(request, id, 'One')
  await addSlide(request, id, 'Two')
  await run(request, id)
  const { endsAt } = (await shownContent(request)).content!.countdown!

  await request.post('/api/presentation/temporary-announcement', {
    data: { content: '<p>Please move a car</p>' },
  })
  expect((await shownContent(request)).content?.countdown ?? null).toBeNull()
  await request.post(`/api/schedules/${id}/steps/1/present`)
  expect((await shownContent(request)).content?.countdown?.endsAt).toBe(endsAt)
})

test('a zero missed while something else was shown never comes later', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const id = await createPresentation(request)
  await addCountdown(request, id, { display: 'over', atZero: 'clear' })
  await addSlide(request, id, 'One')
  await addSlide(request, id, 'Two')
  const second = () => request.post(`/api/schedules/${id}/steps/1/present`)
  const staysOnTwo = async () => {
    // Twice the time left when the zero was missed: it may not come now.
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(await shownText(request)).toBe('<p>Two</p>')
    expect((await shownContent(request)).content?.countdown?.ended).toBeTruthy()
  }

  // It emptied the screens; the slides after it are the operator's again.
  await run(request, id)
  await leaveSeconds(request, 0.5)
  await expect
    .poll(async () => (await shownContent(request)).content)
    .toBeNull()
  await second()
  await staysOnTwo()

  // The operator was elsewhere as it came.
  await run(request, id)
  await leaveSeconds(request, 0.5)
  await request.post('/api/presentation/temporary-announcement', {
    data: { content: '<p>Please move a car</p>' },
  })
  // Its zero passes while something else is shown.
  await new Promise((resolve) => setTimeout(resolve, 1000))
  await second()
  await staysOnTwo()
})

test('its item edited: another time counts again after its end, and off the screens it comes back as set now', async ({
  request,
}) => {
  await turnCountdown(request, true)
  const id = await createPresentation(request)
  const item = await addCountdown(request, id, {
    display: 'over',
    atZero: 'continue',
  })
  await addSlide(request, id, 'One')
  await addSlide(request, id, 'Two')
  const edit = async (change: Record<string, unknown>) => {
    const res = await request.put(
      `/api/schedules/${id}/items/${item.id}/config`,
      {
        data: {
          itemConfig: countdownConfig({
            display: 'over',
            atZero: 'continue',
            ...change,
          }),
        },
      },
    )
    expect(res.ok(), await res.text()).toBeTruthy()
  }
  const countdown = async () => (await shownContent(request)).content?.countdown

  await run(request, id)
  await leaveSeconds(request, 0.5)
  await expect.poll(async () => (await countdown())?.ended).toBe('zero')
  // The service is late: other words alone don't bring it back, a time does.
  await edit({ title: 'Soon' })
  expect((await countdown())?.ended).toBe('zero')
  await edit({ minutes: 5 })
  expect((await countdown())?.ended).toBeNull()

  await request.post('/api/presentation/temporary-announcement', {
    data: { content: '<p>Please move a car</p>' },
  })
  await edit({ minutes: 5, title: 'Nearly there' })
  await request.post(`/api/schedules/${id}/steps/1/present`)
  expect((await countdown())?.config.title).toBe('Nearly there')
  expect((await countdown())?.ended).toBeNull()
})
