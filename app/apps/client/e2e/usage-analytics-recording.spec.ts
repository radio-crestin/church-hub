import { expect, test } from '@playwright/test'

import {
  interceptPostHog,
  type PostHogTraffic,
} from './helpers/posthog-traffic'
import { answer, forgetAnswer, setUsageData } from './helpers/usage-data'

/**
 * The screen recording keeps nothing that points at a person (the privacy
 * fix): rrweb masks texts and inputs, and nothing masks attributes, so a
 * name in a tooltip or a label, an email in a title, a link's secret went
 * into the recording. The page here holds them in every such place; what
 * PostHog would receive holds none of them.
 */

const PERSON = {
  name: 'Ionela Recordescu',
  email: 'ionela.rec@example.ro',
  secret: 'h1RecListenSecret',
}

interface RecordedEvent {
  type: number
  data?: { href?: string }
}

const recorded = (traffic: PostHogTraffic) =>
  traffic.events
    .filter(({ event }) => event === '$snapshot')
    .flatMap(({ properties }) => properties.$snapshot_data as RecordedEvent[])

test.afterEach(async ({ page }) => {
  // As auth.setup.ts leaves it: off for every other spec.
  await setUsageData(page, false)
})

test('the screen recording keeps no name, email, address or link secret', async ({
  page,
  baseURL,
}) => {
  await setUsageData(page, true)
  const traffic = await interceptPostHog(page, { recording: true })
  await forgetAnswer(page)
  await answer(page, true)
  // Recorded from the next load on, as for anyone who said yes before.
  await page.reload()

  await page.evaluate(({ name, email, secret }) => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class="rec-probe" title="${email}" aria-label="${name}" data-value="${name}">
        <img alt="${name}" src="/api/media/1?token=${secret}">
        <a href="/listen/${secret}" title="${name}">${name} ${email}</a>
        <input placeholder="${email}" value="${name}">
      </div>`,
    )
  }, PERSON)

  await expect
    .poll(() => JSON.stringify(recorded(traffic)).includes('rec-probe'), {
      timeout: 30000,
    })
    .toBe(true)
  const events = recorded(traffic)
  expect(events.some(({ type }) => type === 2)).toBe(true)
  for (const { type, data } of events) {
    if (type === 4) expect(data?.href).toMatch(/^app:\/\/church-hub\//)
  }

  const sent = JSON.stringify(events)
  for (const text of [...Object.values(PERSON), 'Ionela', 'Recordescu']) {
    expect(sent).not.toContain(text)
  }
  expect(sent).not.toContain(new URL(baseURL ?? '').host)
})

test('the recording holds no network request or console message, whatever PostHog asks for', async ({
  page,
}) => {
  await setUsageData(page, true)
  const traffic = await interceptPostHog(page, {
    recording: true,
    networkAndConsole: true,
  })
  await forgetAnswer(page)
  await answer(page, true)
  await page.reload()
  // Once the recorder runs (its first full snapshot went), so it would hear them.
  await expect
    .poll(() => recorded(traffic).some(({ type }) => type === 2), {
      timeout: 30000,
    })
    .toBe(true)

  await page.evaluate(async (secret) => {
    // biome-ignore lint/suspicious/noConsole: a console message the recording must not hold
    console.log(`console ${secret}`)
    // biome-ignore lint/suspicious/noConsole: a console error the recording must not hold
    console.error(`console error ${secret}`)
    await fetch(`/api/analytics?probe=${secret}`)
    document.body.insertAdjacentHTML('beforeend', '<i class="rec-probe-2"></i>')
  }, PERSON.secret)

  await expect
    .poll(() => JSON.stringify(recorded(traffic)).includes('rec-probe-2'), {
      timeout: 30000,
    })
    .toBe(true)
  const events = recorded(traffic)
  expect(events.filter(({ type }) => type === 6)).toEqual([])
  expect(JSON.stringify(events)).not.toContain(PERSON.secret)
})
