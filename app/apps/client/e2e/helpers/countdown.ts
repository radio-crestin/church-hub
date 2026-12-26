import { type APIRequestContext, expect } from '@playwright/test'

export const COUNTDOWN_SETTING = 'presentations_countdown'

export interface ShownCountdown {
  itemId: number | null
  config: Record<string, unknown>
  endsAt: number
  pausedMs: number | null
  ended: string | null
}

/** A countdown's settings: ten minutes, then a message. */
export function countdownConfig(
  change: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    until: 'minutes',
    minutes: 10,
    title: 'The service starts in',
    display: 'slide',
    size: 38,
    place: 'center',
    atZero: 'message',
    message: 'Welcome!',
    fadeMusic: false,
    ...change,
  }
}

/** Turns the countdown on or off as Settings > Presentations does. */
export async function turnCountdown(
  request: APIRequestContext,
  on: boolean,
): Promise<void> {
  const res = await request.post('/api/settings/app_settings', {
    data: { key: COUNTDOWN_SETTING, value: String(on) },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
}

/** Back to a church that never touched it. */
export async function forgetCountdownSetting(
  request: APIRequestContext,
): Promise<void> {
  await request.delete(`/api/settings/app_settings/${COUNTDOWN_SETTING}`)
}

/** What the screens show, from the server. */
export async function shownContent(request: APIRequestContext): Promise<{
  isHidden: boolean
  content: {
    type: string
    data: Record<string, unknown>
    countdown?: ShownCountdown | null
  } | null
}> {
  const { data } = await (await request.get('/api/presentation/state')).json()
  return { isHidden: data.isHidden, content: data.temporaryContent }
}

/** Leaves the running countdown this many seconds. */
export async function leaveSeconds(
  request: APIRequestContext,
  seconds: number,
): Promise<void> {
  const { content } = await shownContent(request)
  const left = (content!.countdown!.endsAt - Date.now()) / 1000
  const res = await request.patch('/api/countdown', {
    data: { addSeconds: seconds - left },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
}
