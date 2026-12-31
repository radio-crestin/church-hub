import { openCampSite } from './campSite'
import type { VideoScript } from './types'
import { json } from '../screenshot-demo'

/** Verses shown at the last services, the newest last. */
const VERSES = [
  {
    book: 'Psalmi',
    chapter: 23,
    verse: 1,
    text: 'Domnul este Păstorul meu: nu voi duce lipsă de nimic.',
  },
  {
    book: 'Romani',
    chapter: 8,
    verse: 28,
    text: 'De altă parte, știm că toate lucrurile lucrează împreună spre binele celor ce iubesc pe Dumnezeu.',
  },
  {
    book: 'Ioan',
    chapter: 3,
    verse: 16,
    text: 'Fiindcă atât de mult a iubit Dumnezeu lumea, că a dat pe singurul Lui Fiu.',
  },
]

/**
 * v0.1.130's video. Each scene is filmed in both languages: what it presses is
 * found by its test id, never by its words.
 */
export const videoScript: VideoScript = {
  version: '0.1.130',
  intro: {
    en: "Here is what's new in Church Hub.",
    ro: 'Iată ce e nou în Church Hub.',
  },
  scenes: [
    {
      id: 'section-bar',
      highlight: 0,
      isPoster: true,
      say: {
        en: 'A slim bar at the right shows or hides each section with one click. Hidden sections take no space, and the last button hides them all, then brings them back.',
        ro: 'Din bara îngustă din dreapta, arăți sau ascunzi fiecare secțiune cu un clic. Secțiunile ascunse nu ocupă loc, iar cu ultimul buton le ascunzi pe toate, apoi le arăți din nou.',
      },
      film: async ({ page, hand, start }) => {
        await page.goto('/songs')
        const section = (id: string) =>
          page.getByTestId(`workspace-section-${id}`)
        const all = page.getByTestId('workspace-sections-toggle')
        await section('bookmarks').waitFor()
        await hand.rest(1500)
        start()
        await hand.click(section('bookmarks'))
        await hand.rest(1200)
        await hand.click(section('bookmarks'))
        await hand.rest(1200)
        await hand.click(all)
        await hand.rest(2200)
        await hand.click(all)
        await hand.rest(3000)
      },
    },
    {
      id: 'songs-history',
      highlight: 1,
      say: {
        en: 'Songs now have a history. You see every song shown on the screens, with its day and time. Search it, open a song, or show it again.',
        ro: 'Acum ai un istoric și pentru cântări. Vezi fiecare cântare afișată pe ecrane, cu ziua și ora afișării. Poți căuta în istoric, deschide o cântare sau o poți afișa din nou.',
      },
      film: async ({ page, hand, start }) => {
        await page.goto('/songs')
        const button = page.getByTestId('workspace-section-history')
        const panel = page.getByTestId('songs-shown-panel')
        await button.waitFor()
        if (!(await panel.isVisible())) await button.click()
        const rows = panel.getByTestId('song-shown')
        await rows.first().waitFor()
        await hand.rest(1200)
        start()
        await hand.move(rows.first())
        await hand.rest(2200)
        await hand.move(rows.nth(1))
        await hand.rest(1500)
        await hand.move(rows.nth(1).getByTestId('song-shown-present'))
        await hand.rest(3500)
      },
    },
    {
      id: 'web-page',
      highlight: 2,
      say: {
        en: 'When you open a web page, a large button over it puts it on the screens. Or set up the screen first: the button moves to the top right. And when you rest the mouse on the sound button, you choose how loud the page plays.',
        ro: 'Când deschizi o pagină web, peste ea apare un buton mare cu care o afișezi pe ecrane. Poți și să pregătești mai întâi ecranul. Atunci butonul se mută în dreapta sus. Iar dacă ții cursorul pe butonul de sunet, poți regla volumul paginii.',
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
          await hand.rest(1000)
          start()
          await hand.click(row)
          await page.getByTestId('web-page-view').waitFor()
          await hand.move(page.getByTestId('web-page-show'))
          await hand.rest(1800)
          await hand.click(page.getByTestId('web-page-set-up'))
          await hand.rest(1800)
          await hand.move(page.getByTestId('web-page-sound'))
          const volume = page.getByTestId('web-page-volume').getByRole('slider')
          await volume.waitFor()
          await hand.rest(800)
          await hand.click(volume)
          await hand.rest(1500)
          await hand.click(page.getByTestId('web-page-show'))
          await hand.rest(3000)
        } finally {
          await site.close()
        }
      },
    },
    {
      id: 'bible-history',
      highlight: 3,
      say: {
        en: 'And the Bible history stays. Closing Church Hub, or updating it, no longer empties the verses you have shown.',
        ro: 'Și istoricul versetelor se păstrează. Când închizi sau actualizezi Church Hub, versetele pe care le-ai afișat nu se mai șterg din istoric.',
      },
      film: async ({ page, api, hand, start }) => {
        for (const [i, { book, chapter, verse, text }] of VERSES.entries())
          await json(
            await api.post('/api/bible-history', {
              data: {
                verseId: 900_001 + i,
                reference: `${book} ${chapter}:${verse} - VDCC`,
                text,
                translationAbbreviation: 'VDCC',
                bookName: book,
                translationId: 1,
                bookId: 1 + i,
                chapter,
                verse,
              },
            }),
          )
        await page.goto('/bible')
        const button = page.getByTestId('workspace-section-history')
        const panel = page.getByTestId('workspace-panel-history')
        await button.waitFor()
        if (!(await panel.isVisible())) await button.click()
        const verse = panel.getByText(VERSES[0].text)
        await verse.waitFor()
        await hand.rest(1200)
        start()
        await hand.move(panel.getByText(VERSES[2].text))
        await hand.rest(2000)
        await hand.move(verse)
        await hand.rest(5000)
      },
    },
  ],
}
