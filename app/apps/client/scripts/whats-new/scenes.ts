import type { Page } from '@playwright/test'

import type { Hand } from './hand'
import type { VideoScript } from './types'

/** Finds many songs, and the first two of them have a key. */
const WORD = 'mare'

/** The add window of the demo's presentation, with the word typed in it. */
async function searchInAddWindow(page: Page, hand: Hand) {
  await hand.click(page.getByTestId('schedule-add-item').first())
  await page.getByTestId('add-item-search').waitFor()
  await hand.rest(300)
  await hand.type(WORD)
  await page.getByTestId('add-item-match').nth(1).waitFor()
}

/**
 * v0.1.132's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.132',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'same-order',
      highlight: 0,
      say: {
        en: 'When you search for a song on the Songs page, you know which one comes first. Now, when you add a song to a presentation, the same words bring the same songs, in the same order.',
        ro: 'Când cauți o cântare pe pagina „Cântări”, știi care apare prima. Acum, când adaugi o cântare în prezentare și cauți după aceleași cuvinte, găsești aceleași cântări, în aceeași ordine.',
      },
      film: async ({ page, hand, start }) => {
        await page.goto('/songs')
        const search = page.getByTestId('songs-search')
        await search.waitFor()
        await hand.rest(1000)
        start()
        await hand.click(search)
        await hand.type(WORD)
        const songs = page.getByTestId('song-card-title')
        await songs.nth(1).waitFor()
        await hand.rest(500)
        await hand.move(songs.nth(0))
        await hand.rest(400)
        await hand.move(songs.nth(2))
        await hand.rest(600)
        // Through the menu: a page loaded anew shows the app starting.
        await hand.click(page.getByTestId('sidebar-link-schedules'))
        await hand.click(page.getByTestId('schedule-card-date').first())
        await page.getByTestId('schedule-add-item').first().waitFor()
        await searchInAddWindow(page, hand)
        const matches = page.getByTestId('add-item-match')
        await hand.move(matches.nth(0))
        await hand.rest(400)
        await hand.move(matches.nth(2))
        await hand.rest(1500)
      },
    },
    {
      id: 'yellow-key',
      highlight: 1,
      isPoster: true,
      say: {
        en: "And you see each song's key in yellow, in the list and in the preview, before you add it.",
        ro: 'Și vezi gama fiecărei cântări cu galben, în listă și în previzualizare, înainte să o adaugi.',
      },
      film: async ({ page, demo, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        await page.getByTestId('schedule-add-item').first().waitFor()
        await searchInAddWindow(page, hand)
        await hand.rest(800)
        start()
        const second = page.getByTestId('add-item-match').nth(1)
        await hand.rest(600)
        await hand.click(second)
        await hand.rest(5500)
      },
    },
  ],
}
