import type { VideoScript } from './types'

/**
 * v0.1.133's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.133',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'safer',
      highlight: 0,
      say: {
        en: 'This version makes Church Hub safer on the inside. More than thirty of the parts it is built from were updated, because security holes had become known in their old versions.',
        ro: 'Cu această versiune, Church Hub e mai sigur. Am actualizat peste treizeci de componente ale aplicației fiindcă în versiunile vechi s-au descoperit probleme de securitate.',
      },
      film: async ({ page, hand, start }) => {
        await page.goto('/songs')
        const search = page.getByTestId('songs-search')
        await search.waitFor()
        await hand.rest(1000)
        start()
        await hand.click(search)
        await hand.type('mare')
        const songs = page.getByTestId('song-card-title')
        await songs.nth(1).waitFor()
        await hand.move(songs.nth(0))
        await hand.rest(1200)
        await hand.move(songs.nth(2))
        await hand.rest(1200)
        // Through the menu: a page loaded anew shows the app starting.
        await hand.click(page.getByTestId('sidebar-link-bible'))
        await hand.rest(6000)
      },
    },
    {
      id: 'same-as-before',
      highlight: 1,
      isPoster: true,
      say: {
        en: 'Your songs, your Bible and your screens look and work just as before. After the update, look once at your screens before the service.',
        ro: 'Cântările tale, Biblia și ecranele arată și funcționează la fel ca înainte. După actualizare, aruncă o privire pe ecrane înainte de slujbă.',
      },
      film: async ({ page, demo, hand, start }) => {
        await page.goto(`/schedules/${demo.scheduleId}`)
        const items = page.getByTestId('schedule-item')
        await items.nth(1).waitFor()
        await hand.rest(800)
        start()
        await hand.click(items.nth(1))
        await hand.rest(2500)
        await hand.click(page.getByTestId('schedule-preview-next'))
        await hand.rest(5000)
      },
    },
  ],
}
