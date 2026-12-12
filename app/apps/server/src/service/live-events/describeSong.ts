import type { LiveSong } from './types'
import { toPlainText } from '../../utils/toPlainText'
import type { TemporarySongContent } from '../presentation/types'

export function describeSong(song: TemporarySongContent): LiveSong {
  const slide = song.slides[song.currentSlideIndex]
  return {
    id: song.songId,
    title: toPlainText(song.displayTitle ?? song.title),
    number: song.titleNumber ?? null,
    musicalKey: song.keyLine ?? null,
    slideIndex: song.currentSlideIndex,
    slideCount: song.slides.length,
    slideText: slide ? toPlainText(slide.content) : '',
  }
}
