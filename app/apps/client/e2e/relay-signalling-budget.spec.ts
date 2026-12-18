import { cpus, loadavg } from 'node:os'
import { expect, test } from '@playwright/test'

import { answerTime, makeOffer } from './helpers/answer-time'
import type { BackendProcess } from './helpers/backend-process'
import { relayRequests, totalOf } from './helpers/relay-requests'
import { RELAY_BUDGET } from './helpers/resource-budgets'
import { startSignalingRelayProcess } from './helpers/signaling-relay'
import {
  checksTimingBudgets,
  MAX_LOAD_PER_CORE,
} from './helpers/timing-budgets'
import { SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * The computer's room on the signaling relay (remote access, shared screens
 * and live translation all keep one) costs the relay a request or two a
 * minute while nobody connects, and a phone's offer is still answered at
 * once (CH-264). Before, the room asked for offers every 2 s.
 */

/** Long enough for a held request or two to come back. */
const MEASURE_MS = 60_000
/** The room's first requests (register, ICE servers) are over by then. */
const SETTLE_MS = 3000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What was measured, on the test's report. */
const report = (type: string, description: unknown) =>
  test
    .info()
    .annotations.push({ type, description: JSON.stringify(description) })

let relay: BackendProcess
test.beforeAll(async () => {
  relay = await startSignalingRelayProcess()
})
test.afterAll(() => relay.stop())

test('an idle room barely asks the relay, and a phone is answered at once', async ({
  page,
  request,
}) => {
  test.setTimeout(MEASURE_MS + 120_000)
  await page.goto('/')
  const res = await page.request.put('/api/remote-access', {
    data: { enabled: true },
  })
  expect(res.ok()).toBe(true)
  const { secret } = (await res.json()).data as { secret: string }

  try {
    await sleep(SETTLE_MS)
    const from = relay.log().length
    await sleep(MEASURE_MS)
    const idle = relayRequests(relay.log(), from)
    const perMin = (totalOf(idle) * 60_000) / MEASURE_MS
    report('relay requests a minute, idle', { perMin, idle })
    expect(perMin, JSON.stringify(idle)).toBeLessThanOrEqual(
      RELAY_BUDGET.idleRequestsPerMin,
    )

    const times: number[] = []
    for (let i = 0; i < 3; i++) {
      const offer = await makeOffer(page)
      times.push(await answerTime(request, SIGNALING_RELAY_URL, secret, offer))
    }
    const load = loadavg()[0] / cpus().length
    report('offer answered after (ms)', { times, loadPerCore: load })
    if (checksTimingBudgets && load <= MAX_LOAD_PER_CORE) {
      expect(Math.max(...times)).toBeLessThanOrEqual(RELAY_BUDGET.answerMs)
    }
  } finally {
    await page.request.put('/api/remote-access', { data: { enabled: false } })
  }
})
