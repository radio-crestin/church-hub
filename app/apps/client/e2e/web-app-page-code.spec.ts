import { expect, test } from '@playwright/test'

import { scriptsLoaded } from './helpers/page-scripts'
import { PublicAppServer } from './helpers/public-app'
import { pageApi, waitForApp } from './helpers/web-app'
import enSongs from '../src/i18n/locales/en/songs.json' with { type: 'json' }
import roSongs from '../src/i18n/locales/ro/songs.json' with { type: 'json' }

/**
 * A page of the web app downloads its own code: the router's core, the
 * page's chunk and the texts of the app's language, never what only other
 * pages or a click use. Chunks are read off Vite's manifest of the e2e's
 * public build. How the app is split: docs/web-app-boot-measurements.md.
 */

const publicApp = new PublicAppServer()

/** What opening the songs page in `language` never needs. */
const notOnTheSongsPage = (language: string) => [
  // Export: the PowerPoint writer and jszip.
  'src/features/song-export/utils/generatePptx.ts',
  'jszip.min',
  // The slide dialog's text editor (tiptap).
  'src/features/schedules/components/InsertSlideModal.tsx',
  // The release notes (Settings > Updates, About).
  'useReleaseNotes',
  // Bible book names in a language other than the app's.
  'src/i18n/locales/de/bibleBooks.json',
  // Another page's own texts: Music's.
  `src/i18n/locales/${language}/music.json`,
]

const LANGUAGES = [
  { language: 'en', locale: 'en-US', other: 'ro', search: enSongs.search },
  { language: 'ro', locale: 'ro-RO', other: 'en', search: roSongs.search },
] as const

test.describe
  .serial('A page of the web app', () => {
    test.beforeAll(async () => {
      // The public app's build takes a while.
      test.setTimeout(300_000)
      await publicApp.start()
    })

    test.afterAll(async () => {
      await publicApp.stop()
    })

    for (const { language, locale, other, search } of LANGUAGES) {
      test(`the songs page in ${language} downloads its own code and its language's texts only`, async ({
        browser,
      }) => {
        test.setTimeout(240_000)
        const guest = await browser.newContext({ locale })
        // The app in `language` from its first texts on: the language the
        // browser last showed (i18next's cache) and the saved one agree.
        await guest.addInitScript((lang) => {
          localStorage.setItem('church-hub-language', lang)
        }, language)
        const page = await guest.newPage()
        await page.goto(`${publicApp.url}/songs`)
        await waitForApp(page)
        await pageApi(page, 'POST', '/api/settings/app_settings', {
          key: 'language',
          value: language,
        })
        await page.reload()
        await waitForApp(page)
        await expect(page.getByPlaceholder(search.placeholder)).toBeVisible({
          timeout: 60_000,
        })

        const [ownTexts, otherTexts, notNeeded] = await Promise.all([
          // The shell's texts, one file per language (vite.config.ts).
          publicApp.chunkPath(`texts-${language}`),
          publicApp.chunkPath(`texts-${other}`),
          Promise.all(
            notOnTheSongsPage(language).map((chunk) =>
              publicApp.chunkPath(chunk),
            ),
          ),
        ])
        const { paths } = await scriptsLoaded(page)
        expect(paths).toContain(ownTexts)
        expect(paths).not.toContain(otherTexts)
        expect(paths.filter((path) => notNeeded.includes(path))).toEqual([])
        await guest.close()
      })
    }
  })
