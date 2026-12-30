import type { Page } from '@playwright/test'

import { openCampSite } from './campSite'
import type { VideoScript } from './types'
import { setRemoteAccess } from '../../e2e/helpers/set-remote-access'

/**
 * The demo computer reaches no relay and lets no network in: said to do both,
 * or the page shows the church network's code, or asks to let phones in first.
 */
async function showAsOnline(page: Page) {
  await page.route('**/api/network/lan-access', (route) =>
    route.fulfill({
      json: { data: { on: true, blocked: false, platform: 'linux' } },
    }),
  )
  // Its code never names the network of the computer that films it.
  await page.route('**/api/remote-access', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    if (body.data.link) body.data.link.addresses = ['192.168.1.20']
    await route.fulfill({ response, json: body })
  })
  await page.route('**/api/backend/status', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.data.relay.unreachableSince = null
    await route.fulfill({ response, json: body })
  })
}

/** The demo church is new: said to have codes from before the update, until they are stopped. */
async function haveOldCodes(page: Page) {
  let count = 4
  await page.route('**/api/old-sign-ins', async (route) => {
    if (route.request().method() === 'DELETE') count = 0
    const lastUsedAt = count ? Date.now() - 2 * 86_400_000 : null
    await route.fulfill({ json: { data: { count, lastUsedAt } } })
  })
}

/**
 * v0.1.125's video, with the scenes of v0.1.124, which was never published.
 * Each scene is filmed in both languages: what it presses is found by its test
 * id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.125',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'encrypted',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'Church Hub is now encrypted on the church Wi-Fi too. Connect a phone with a new code, and nobody else on the network can read what it sends.',
        ro: 'Church Hub e acum criptat și pe Wi-Fi-ul bisericii. Conectează un telefon cu un cod nou și nimeni altcineva din rețea nu va putea citi ce trimite.',
      },
      film: async ({ page, api, hand, start }) => {
        await setRemoteAccess(api, true)
        await showAsOnline(page)
        await page.goto('/settings/phones')
        const code = page.locator(
          '[data-testid=pairing-qr][data-url*="/pair#"]',
        )
        await code.waitFor()
        await hand.rest(1200)
        start()
        await hand.move(page.getByTestId('phone-account'))
        await hand.rest(1200)
        await hand.move(page.getByTestId('pairing-code-kind'))
        await hand.rest(1500)
        await hand.move(code)
        await hand.rest(4000)
      },
    },
    {
      id: 'old-codes',
      highlight: 1,
      say: {
        en: 'Codes from before the update still work. Once every phone and screen has a new one, stop all the old codes with one button.',
        ro: 'Codurile de dinainte de actualizare încă merg. Când fiecare telefon și fiecare ecran are un cod nou, le poți opri pe toate cele vechi dintr-o singură apăsare.',
      },
      film: async ({ page, api, hand, start }) => {
        await setRemoteAccess(api, true)
        await showAsOnline(page)
        await haveOldCodes(page)
        await page.goto('/settings/phones')
        await page.locator('[data-testid=pairing-qr]').waitFor()
        const row = page.getByTestId('old-codes')
        await row.scrollIntoViewIfNeeded()
        await hand.rest(1200)
        start()
        await hand.move(row)
        await hand.rest(3000)
        await hand.click(page.getByTestId('old-codes-stop'))
        const question = page.getByRole('dialog')
        await question.waitFor()
        await hand.rest(2000)
        // The first button keeps them, the second stops them.
        await hand.click(question.getByRole('button').last())
        await row.waitFor({ state: 'hidden' })
        await hand.rest(2000)
      },
    },
    {
      id: 'terminals',
      highlight: 2,
      say: {
        en: "And from a phone connected with a new code, you can open the terminals of Mixer's agents. You can turn this off in Settings.",
        ro: 'Iar de pe un telefon conectat cu un cod nou, poți deschide terminalele agenților din Mixer. Poți dezactiva accesul din Setări.',
      },
      film: async ({ page, hand, start }) => {
        await showAsOnline(page)
        await page.goto('/settings/mixing/agents')
        const allowed = page.getByTestId('mixing-terminals-other-devices')
        await allowed.waitFor()
        await hand.rest(1200)
        start()
        await hand.move(allowed)
        await hand.rest(5500)
      },
    },
    {
      id: 'obs',
      highlight: 3,
      say: {
        en: 'Church Hub now leaves OBS alone when it starts. It connects by itself only if you want it to, and a second Church Hub no longer takes the sound out of your livestream.',
        ro: 'Acum, când pornește, Church Hub lasă în pace OBS. Se conectează automat doar dacă vrei tu, iar dacă deschizi Church Hub de două ori, nu mai pierzi sunetul din transmisiune.',
      },
      film: async ({ page, hand, start }) => {
        await page.goto('/settings/livestream/obs')
        const connects = page.getByTestId('obs-auto-connect')
        await connects.waitFor()
        await hand.rest(1200)
        start()
        await hand.move(connects)
        await hand.rest(2000)
        await hand.click(connects)
        await hand.rest(6500)
      },
    },
    {
      id: 'web-page',
      highlight: 4,
      say: {
        en: 'And a web page on your screens stays a web page. It can no longer reach the other programs on the church computer.',
        ro: 'Iar o pagină web de pe ecranele tale rămâne o simplă pagină web. Nu mai poate accesa celelalte programe de pe calculatorul bisericii.',
      },
      film: async ({ page, demo, language, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        const add = page.getByTestId('schedule-add-item').first()
        await add.waitFor()
        const site = await openCampSite(page, language)
        try {
          await hand.click(add)
          await hand.type(site.address)
          // The first match is the one Enter takes: it is there once it is chosen.
          await page.getByRole('option', { selected: true }).waitFor()
          await page.keyboard.press('Enter')
          const row = page
            .getByTestId('schedule-item')
            .filter({ hasText: site.title })
          await row.waitFor()
          await hand.rest(800)
          start()
          await hand.click(row)
          await page.getByTestId('web-page-view').waitFor()
          await hand.rest(1500)
          await hand.click(page.getByTestId('web-page-show'))
          await hand.rest(4500)
        } finally {
          await site.close()
        }
      },
    },
  ],
}
