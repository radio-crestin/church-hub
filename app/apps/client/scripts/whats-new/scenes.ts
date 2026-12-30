import type { APIRequestContext, Page } from '@playwright/test'

import type { VideoScript } from './types'
import { json } from '../screenshot-demo'

const LEAD_VOX = 'ch/13'
const KICK = 'ch/01'

const connect = async (api: APIRequestContext) =>
  json(await api.post('/api/mixing/connect', { data: { kind: 'practice' } }))

/**
 * The demo mixer, with its band, just added; nothing real is touched. It keeps
 * its mutes when it is removed, so those of the scene before go first.
 */
async function openDemoMixer(page: Page, api: APIRequestContext) {
  await connect(api)
  const changes = [1, 13].map((number) => ({
    target: { kind: 'channel', number },
    param: 'on',
    value: true,
  }))
  await json(await api.post('/api/mixing/apply', { data: { changes } }))
  await json(await api.post('/api/mixing/disconnect'))
  const { consoles } = await json<{ consoles: { id: string }[] }>(
    await api.get('/api/mixing/consoles'),
  )
  for (const { id } of consoles)
    await json(await api.delete(`/api/mixing/consoles/${id}`))
  await connect(api)
  await page.goto('/mixing')
  await mute(page, LEAD_VOX).waitFor()
}

const mute = (page: Page, channel: string) =>
  page.getByTestId(`mixing-strip-${channel}-mute`)
/** Each once it has something to take back or bring back. */
const undo = (page: Page) => page.locator('[data-testid=mixing-undo]:enabled')
const redo = (page: Page) => page.locator('[data-testid=mixing-redo]:enabled')

/**
 * v0.1.123's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.123',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'undo',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'Undo in Mixer always takes back your last change now, however soon you press it.',
        ro: 'Acum, în Mixer, când apeși Anulează, se anulează mereu ultima modificare, oricât de repede ai apăsa.',
      },
      film: async ({ page, api, hand, start }) => {
        await openDemoMixer(page, api)
        await hand.rest(1200)
        start()
        await hand.click(mute(page, KICK))
        await hand.rest(800)
        await hand.click(mute(page, LEAD_VOX))
        await hand.click(undo(page))
        await hand.rest(2500)
      },
    },
    {
      id: 'redo',
      highlight: 1,
      say: {
        en: 'Went back too far? Press Redo, and your changes come back one by one.',
        ro: 'Ai anulat prea mult? Apasă Refă și îți recuperezi modificările una câte una.',
      },
      film: async ({ page, api, hand, start }) => {
        await openDemoMixer(page, api)
        await mute(page, KICK).click()
        await mute(page, LEAD_VOX).click()
        await hand.rest(1200)
        start()
        for (const button of [undo(page), undo(page), redo(page), redo(page)]) {
          await button.waitFor()
          await hand.click(button)
          await hand.rest(900)
        }
        await hand.rest(1200)
      },
    },
    {
      id: 'mixer-kept',
      highlight: 2,
      say: {
        en: 'And if Undo would remove a mixer, Church Hub asks you first. Keep it, and nothing changes.',
        ro: 'Iar dacă ar urma să elimini un mixer apăsând Anulează, Church Hub te întreabă mai întâi. Dacă îl păstrezi, nu se schimbă nimic.',
      },
      film: async ({ page, api, hand, start }) => {
        await openDemoMixer(page, api)
        await undo(page).waitFor()
        await hand.rest(1200)
        start()
        await hand.click(undo(page))
        const question = page.getByTestId('mixing-undo-removes-mixer')
        await question.waitFor()
        await hand.rest(2800)
        // The first button keeps the mixer, the second removes it.
        await hand.click(question.getByRole('button').first())
        await question.waitFor({ state: 'hidden' })
        await hand.rest(2000)
      },
    },
  ],
}
