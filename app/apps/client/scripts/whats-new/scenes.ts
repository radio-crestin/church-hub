import type { Page } from '@playwright/test'

import { openCampSite } from './campSite'
import type { Hand } from './hand'
import type { InBoth, Language, VideoScript } from './types'
import { json, present } from '../screenshot-demo'

const items = (page: Page) => page.getByTestId('schedule-item')

const PIANO: InBoth = {
  en: 'The piano starts alone',
  ro: 'Pianul începe singur',
}
const PRAYER: InBoth = { en: 'Prayer', ro: 'Rugăciune' }

/** Written in the window of a note, and kept. */
async function writeNote(
  page: Page,
  hand: Hand,
  text: InBoth,
  language: Language,
) {
  await page.getByTestId('item-note-text').waitFor()
  await hand.rest(500)
  await hand.type(text[language])
  await hand.rest(600)
  await hand.click(page.getByTestId('item-note-save'))
}

/**
 * v0.1.131's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.131',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'web-page-section',
      highlight: 0,
      say: {
        en: 'You can now show just a part of a web page. Press Section, draw a frame over the part you want, and use it. The screens show only that part, as large as it fits.',
        ro: 'Acum poți afișa doar o parte dintr-o pagină web. Apasă Secțiune, încadrează partea dorită și apasă Folosește secțiunea. Pe ecrane apare doar acea parte, mărită cât încape.',
      },
      film: async ({ page, api, demo, language, hand, start, stop }) => {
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
          const row = items(page).filter({ hasText: site.title })
          await row.waitFor()
          await row.click()
          await page.getByTestId('web-page-view').waitFor()
          await hand.rest(1500)
          start()
          await hand.rest(600)
          await hand.click(page.getByTestId('web-page-section-start'))
          await hand.rest(700)
          await hand.drag(
            page.getByTestId('web-page-section-tool'),
            { x: 0.05, y: 0.18 },
            { x: 0.8, y: 0.56 },
          )
          await hand.rest(900)
          await hand.click(page.getByTestId('web-page-section-use'))
          await hand.rest(1200)
          await hand.click(page.getByTestId('web-page-show'))
          await hand.rest(1500)
          // What the projector shows.
          const [screen] = await json<{ id: number }[]>(
            await api.get('/api/screens'),
          )
          await page.goto(`/screen/${screen!.id}`)
          await hand.rest(3500)
          stop()
        } finally {
          await site.close()
        }
      },
    },
    {
      id: 'web-page-button',
      highlight: 1,
      isPoster: true,
      say: {
        en: 'The new web page button, beside Share, opens a page that only you see. Type what you are looking for, and Google finds it. When the page is ready, show it on the screens.',
        ro: 'Noul buton Pagină web, de lângă Invită, deschide o pagină pe care o vezi doar tu. Scrie ce cauți și Google găsește pentru tine. Când pagina e gata, afișeaz-o pe ecrane.',
      },
      film: async ({ page, language, hand, start, stop }) => {
        await page.goto('/present')
        // The button is there once the desktop app is.
        const site = await openCampSite(page, language)
        try {
          const button = page.getByTestId('control-room-web-page')
          await button.waitFor()
          await hand.rest(1200)
          start()
          await hand.rest(500)
          await hand.click(button)
          await page.getByTestId('web-page-address').waitFor()
          await hand.rest(900)
          await hand.type(site.title)
          await hand.rest(300)
          await page.keyboard.press('Enter')
          await hand.rest(1500)
          await hand.click(page.getByTestId('web-page-stage'))
          await hand.rest(1800)
          await hand.click(page.getByTestId('web-page-show'))
          await hand.rest(3500)
          stop()
        } finally {
          await site.close()
        }
      },
    },
    {
      id: 'notes',
      highlight: 2,
      say: {
        en: 'Any item in a presentation can have a note, for example how a song starts. You see it in the list, and it never shows on a screen.',
        ro: 'Poți adăuga o notiță la orice element din prezentare. De exemplu, poți scrie cum începe o cântare. Vezi notița în listă, dar pe ecrane nu apare niciodată.',
      },
      film: async ({ page, demo, language, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        const song = items(page).nth(1)
        await song.waitFor()
        await hand.rest(1200)
        start()
        await hand.click(song.getByTestId('schedule-item-options'))
        await hand.rest(500)
        await hand.click(page.getByTestId('schedule-item-menu-note'))
        await writeNote(page, hand, PIANO, language)
        await hand.move(song.getByTestId('schedule-item-note'))
        await hand.rest(3500)
      },
    },
    {
      id: 'blank-screen',
      highlight: 3,
      say: {
        en: 'And between two items you can add a blank screen, for example for a prayer. The presentation stops there, and the screens show nothing until you go on.',
        ro: 'Iar între două elemente poți adăuga un ecran gol, de exemplu pentru o rugăciune. Prezentarea se oprește acolo și pe ecrane nu se vede nimic până când treci mai departe.',
      },
      film: async ({ page, api, demo, language, hand, start }) => {
        await present(api, demo.songIds[4]!)
        await page.goto(`/schedules/${demo.scheduleId}`)
        // Before the announcement, the program's sixth.
        const before = page.getByTestId('schedule-quick-insert-bar').nth(4)
        await before.waitFor()
        await hand.rest(1500)
        start()
        await hand.click(before.getByTestId('schedule-quick-insert'))
        await hand.rest(700)
        await hand.click(page.getByTestId('add-schedule-item-blank'))
        await writeNote(page, hand, PRAYER, language)
        await hand.rest(900)
        const blank = items(page).nth(5)
        await hand.click(blank)
        await hand.rest(500)
        await hand.click(blank.locator('[data-testid^=schedule-sub-item-]'))
        await hand.rest(4500)
      },
    },
  ],
}
