import { parseOpenSongXml } from '@church-hub/song-formats'

import type { UpsertSongInput } from '~/features/songs/types'

/** A library song (its OpenSong file) as a new song of this library. */
export function librarySongInput(xml: string): UpsertSongInput {
  const { title, slides, metadata } = parseOpenSongXml(xml, undefined, {
    exactTitle: true,
  })
  return {
    title,
    sourceFilename: metadata.sourceFilename,
    author: metadata.author,
    copyright: metadata.copyright,
    ccli: metadata.ccli,
    tempo: metadata.tempo,
    timeSignature: metadata.timeSignature,
    theme: metadata.theme,
    altTheme: metadata.altTheme,
    hymnNumber: metadata.hymnNumber,
    keyLine: metadata.keyLine,
    presentationOrder: metadata.presentationOrder,
    slides: slides.map((slide, sortOrder) => ({
      content: slide.htmlContent,
      sortOrder,
      label: slide.label ?? null,
    })),
  }
}
