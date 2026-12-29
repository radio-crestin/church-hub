import type { Page } from '@playwright/test'

import { openCampSite } from './campSite'
import type { VideoScript } from './types'
import { json } from '../screenshot-demo'

const JOHN = { en: 'John 3:16', ro: 'Ioan 3:16' }

/** The first match is the one Enter takes: it is there once it is chosen. */
const firstMatch = (page: Page) => page.getByRole('option', { selected: true })

/**
 * v0.1.122's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.122',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'web-page',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'You can now put a web page on the screens. Add it by its address, get it ready where only you see it, then press Show on screens.',
        ro: 'Acum poți pune o pagină web pe ecrane. O adaugi după adresă, o pregătești văzând-o doar tu, apoi apeși Arată pe ecrane.',
      },
      film: async ({ page, demo, language, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        const add = page.getByTestId('schedule-add-item').first()
        await add.waitFor()
        const site = await openCampSite(page, language)
        try {
          await hand.rest(1200)
          start()
          await hand.click(add)
          await hand.type(site.address)
          await firstMatch(page).waitFor()
          await hand.rest(1200)
          await page.keyboard.press('Enter')
          const row = page
            .getByTestId('schedule-item')
            .filter({ hasText: site.title })
          await row.waitFor()
          await hand.rest(500)
          await hand.click(row)
          await page.getByTestId('web-page-view').waitFor()
          await hand.rest(1500)
          await hand.click(page.getByTestId('web-page-show'))
          await hand.rest(2200)
        } finally {
          await site.close()
        }
      },
    },
    {
      id: 'web-page-control',
      highlight: 1,
      say: {
        en: 'Then click, scroll and type right in the preview. Everyone sees the same page, and Hide or Escape takes it off at once.',
        ro: 'Apoi dai clic, derulezi și scrii chiar în previzualizare. Toți văd aceeași pagină, iar cu Ascunde sau Escape dispare imediat.',
      },
      film: async ({ page, api, demo, language, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        const site = await openCampSite(page, language)
        try {
          await json(
            await api.post(`/api/schedules/${demo.scheduleId}/items`, {
              data: {
                media: {
                  itemType: 'web_page',
                  itemConfig: {
                    url: `https://${site.address}`,
                    title: site.title,
                  },
                },
              },
            }),
          )
          await page.reload()
          const row = page
            .getByTestId('schedule-item')
            .filter({ hasText: site.title })
            .last()
          await row.click()
          await page.getByTestId('web-page-show').click()
          const stage = page.getByTestId('web-page-stage')
          await stage.getByTestId('web-page-view').waitFor()
          await hand.rest(1500)
          start()
          await hand.move(stage)
          await hand.rest(400)
          for (let turn = 0; turn < 12; turn++) {
            await page.mouse.wheel(0, 120)
            await hand.rest(110)
          }
          await hand.rest(700)
          await hand.click(stage)
          await hand.type('Ana Pop')
          await hand.rest(1500)
          await page.keyboard.press('Escape')
          await hand.rest(1200)
        } finally {
          await site.close()
        }
      },
    },
    {
      id: 'add-search',
      highlight: 2,
      say: {
        en: 'Adding to a presentation is one search now. Press Control K, type a verse, a song or a web address, and press Enter.',
        ro: 'Acum adaugi orice în prezentare dintr-o singură căutare. Apeși Control K, scrii un verset, o cântare sau o adresă web și apeși Enter.',
      },
      film: async ({ page, demo, language, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        await page.getByTestId('schedule-item').first().waitFor()
        await hand.rest(1200)
        start()
        for (const what of [JOHN[language], 'mare']) {
          await page.keyboard.press('ControlOrMeta+k')
          await page.getByTestId('add-item-search').waitFor()
          await hand.rest(400)
          await hand.type(what)
          await firstMatch(page).waitFor()
          await hand.rest(1200)
          await page.keyboard.press('Enter')
          await hand.rest(900)
        }
        await hand.rest(900)
      },
    },
  ],
}
