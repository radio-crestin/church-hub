import type { QueryClient } from '@tanstack/react-query'

/**
 * Many songs or programs changed on another device or behind the pages: the
 * lists and what is open of them (a song, its chords, a program) load again.
 */
export function readSongsAgain(queryClient: QueryClient): void {
  for (const queryKey of [
    ['songs'],
    ['song'],
    ['song-group'],
    ['chord-versions'],
    ['categories'],
    ['song-tags'],
    ['schedules'],
    ['schedule'],
  ]) {
    void queryClient.invalidateQueries({ queryKey })
  }
}
