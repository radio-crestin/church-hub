/**
 * The store screenshots' church: the test server's fresh database with no
 * large library, as a church starts. Its default songs and Bibles go; the
 * made-up songs come in from their OpenSong files (store-songs.ts), and
 * the public-domain Bible the phone's demo reads (Cornilescu 1928 or the King
 * James Version) is imported. Then the screenshots' program (seedProgram).
 */
import { parseOpenSongXml } from '@church-hub/song-formats'
import type { APIRequestContext } from '@playwright/test'

import {
  type Demo,
  type DemoProgram,
  json,
  seedProgram,
} from './screenshot-demo.ts'
import { openSongXml, STORE_SONGS, type StoreLanguage } from './store-songs.ts'
import { RADIO_CRESTIN_BIBLES } from '../src/features/phone-start/service/radioCrestinBible.ts'
import bibleBooksRo from '../src/i18n/locales/ro/bibleBooks.json'

const PROGRAM: Record<StoreLanguage, DemoProgram> = {
  ro: {
    title: 'Duminică dimineața',
    bookName: 'Ioan',
    announcement: '<p>Joi, la ora 19:00, seară de rugăciune</p>',
  },
  en: {
    title: 'Sunday morning',
    bookName: 'John',
    announcement: '<p>Prayer meeting on Thursday at 7 pm</p>',
  },
}

/** A page of songs at a time: the bulk delete takes their ids. */
const PAGE = 2000

async function removeEverySong(request: APIRequestContext) {
  for (;;) {
    const { songs } = await json<{ songs: { id: number }[] }>(
      await request.get(`/api/songs?limit=${PAGE}`),
    )
    if (songs.length === 0) return
    await json(
      await request.delete('/api/songs/bulk', {
        data: { ids: songs.map((song) => song.id) },
      }),
    )
  }
}

/**
 * Radio Crestin's files name no book, and the import names them in English
 * (the screens would say "John 3:16"): Cornilescu 1928 gets the app's
 * Romanian names, its books numbered in bibleBooks.json's order.
 */
function withRomanianBookNames(xml: string): string {
  const names = Object.values(bibleBooksRo).map((book) => book.name)
  return xml.replace(
    /<book number="(\d+)"/g,
    (tag, number) => `${tag} name="${names[Number(number) - 1]}"`,
  )
}

async function replaceBibles(
  request: APIRequestContext,
  language: StoreLanguage,
  bibleXml: string,
) {
  const seeded = await json<{ id: number }[]>(
    await request.get('/api/bible/translations'),
  )
  for (const { id } of seeded)
    await json(await request.delete(`/api/bible/translations/${id}`))
  const { name, abbreviation } = RADIO_CRESTIN_BIBLES[language]
  const { id } = await json<{ id: number }>(
    await request.post('/api/bible/translations', {
      data: {
        xmlContent:
          language === 'ro' ? withRomanianBookNames(bibleXml) : bibleXml,
        name,
        abbreviation,
        language,
      },
    }),
  )
  // The Bible page reads the one selected: the deleted default was.
  await json(
    await request.post('/api/settings/app_settings', {
      data: {
        key: 'selected_bible_translations',
        value: JSON.stringify({ translationIds: [id] }),
      },
    }),
  )
}

/** The songs as the app imports OpenSong files: parsed, then sent in one batch. */
async function importSongs(
  request: APIRequestContext,
  language: StoreLanguage,
): Promise<number[]> {
  const songs = STORE_SONGS[language].map((song) => {
    const { title, slides, metadata } = parseOpenSongXml(openSongXml(song))
    return {
      title,
      keyLine: metadata.keyLine,
      presentationOrder: metadata.presentationOrder,
      slides: slides.map((slide, sortOrder) => ({
        content: slide.htmlContent,
        sortOrder,
        label: slide.label,
      })),
    }
  })
  const { songIds } = await json<{ songIds: number[] }>(
    await request.post('/api/songs/batch', { data: { songs } }),
  )
  if (songIds.length !== songs.length)
    throw new Error(`imported ${songIds.length} of ${songs.length} songs`)
  return songIds
}

export async function seedStoreDemo(
  request: APIRequestContext,
  language: StoreLanguage,
  bibleXml: string,
): Promise<Demo> {
  await removeEverySong(request)
  await replaceBibles(request, language, bibleXml)
  const songIds = await importSongs(request, language)
  return seedProgram(request, songIds, PROGRAM[language])
}
