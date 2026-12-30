import type { Page } from '@playwright/test'

import type { VideoScript } from './types'
import { setRemoteAccess } from '../../e2e/helpers/set-remote-access'

/**
 * The church network's code on a Windows computer whose firewall keeps phones
 * out: the computer that films it is neither. Its code never names the network
 * it is filmed on.
 */
async function showBlockedByWindows(page: Page) {
  await page.route('**/api/network/lan-access', (route) =>
    route.fulfill({
      json: { data: { on: true, blocked: true, platform: 'win32' } },
    }),
  )
  await page.route('**/api/remote-access', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    if (body.data.link) body.data.link.addresses = ['192.168.1.20']
    await route.fulfill({ response, json: body })
  })
}

/** A save waits its turn, as on a computer at work on something heavy. */
async function savesWaitTheirTurn(page: Page) {
  await page.route('**/api/songs', async (route) => {
    if (route.request().method() === 'POST') await page.waitForTimeout(3000)
    await route.continue()
  })
}

/**
 * v0.1.127's video.
 *
 * Each scene is filmed in both languages: what it presses is found by its test
 * id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.127',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'phone-code',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'On a slow Windows computer, the code that connects a phone now always appears. And if Windows keeps phones out, Church Hub tells you, and shows you where to allow them.',
        ro: 'Pe un calculator lent cu Windows, codul de conectare a telefonului apare acum de fiecare dată. Iar dacă Windows blochează conectarea telefoanelor, Church Hub te anunță și îți arată de unde le poți permite să se conecteze.',
      },
      film: async ({ page, api, hand, start }) => {
        await setRemoteAccess(api, false)
        await showBlockedByWindows(page)
        await page.goto('/settings/phones')
        const code = page.getByTestId('pairing-qr')
        const warning = page.getByTestId('lan-access-blocked')
        await code.waitFor()
        await warning.waitFor()
        await hand.rest(1200)
        start()
        await hand.move(code)
        await hand.rest(3500)
        await hand.move(warning)
        await hand.rest(6000)
      },
    },
    {
      id: 'busy-save',
      highlight: 1,
      say: {
        en: 'And when the computer is very busy, what you save no longer fails. It waits its turn, and is saved a little later.',
        ro: 'Iar când calculatorul e foarte ocupat, nu mai apar erori la salvare. Modificările așteaptă la rând și se salvează puțin mai târziu.',
      },
      film: async ({ page, demo, hand, start }) => {
        await savesWaitTheirTurn(page)
        await page.goto(`/songs/${demo.songIds[3]}/edit`)
        const save = page.getByTestId('song-editor-save')
        const title = page
          .getByTestId('song-editor-details')
          .getByRole('textbox')
          .first()
        await title.waitFor()
        await hand.rest(1000)
        start()
        await hand.click(title)
        await page.keyboard.press('End')
        await hand.type(' nostru')
        await hand.click(save)
        await save.waitFor({ state: 'hidden' })
        await hand.rest(3500)
      },
    },
  ],
}
