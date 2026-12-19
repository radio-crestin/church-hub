import { slideChordLines } from '@church-hub/song-formats'

import type { SharedSongInput, SharedSongSlide } from './types'
import type { SongWithSlides } from '../songs/types'

/** A slide's lines, each word with its chord, as every screen reads them. */
function toSlide(slide: SongWithSlides['slides'][number]): SharedSongSlide {
  const lines = slideChordLines(slide.content, slide.chords).map((line) =>
    line.map(({ word, chord, charIndex }) =>
      chord ? { word, chord, ...(charIndex ? { charIndex } : {}) } : { word },
    ),
  )
  return { label: slide.label, lines }
}

/** The song as its public page shows it. */
export function toSharedSong(song: SongWithSlides): SharedSongInput {
  return {
    title: song.title,
    author: song.author,
    copyright: song.copyright,
    keyLine: song.keyLine,
    slides: [...song.slides]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(toSlide),
  }
}
