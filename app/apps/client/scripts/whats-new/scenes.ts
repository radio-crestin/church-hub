import { openCampSite } from './campSite'
import type { VideoScript } from './types'

/**
 * v0.1.125's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.125',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'obs',
      highlight: 0,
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
      highlight: 1,
      isPoster: true,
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
