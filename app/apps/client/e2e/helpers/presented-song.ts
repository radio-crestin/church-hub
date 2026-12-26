import type { APIRequestContext } from '@playwright/test'

interface PresentedSong {
  slides: { content: string }[]
  currentSlideIndex: number
}

/** The song on the screens, as the server gives it to them. */
async function presentedSong(
  request: APIRequestContext,
): Promise<PresentedSong | null> {
  const response = await request.get('/api/presentation/state')
  const { data } = await response.json()
  return data.temporaryContent?.type === 'song'
    ? data.temporaryContent.data
    : null
}

/** Each slide of the song on the screens, in the order they are shown. */
export async function presentedSlides(
  request: APIRequestContext,
): Promise<string[]> {
  const song = await presentedSong(request)
  return song?.slides.map((slide) => slide.content) ?? []
}

/** The words on the screens; null when no song is. */
export async function shownSlide(
  request: APIRequestContext,
): Promise<string | null> {
  const song = await presentedSong(request)
  return song?.slides[song.currentSlideIndex]?.content ?? null
}
