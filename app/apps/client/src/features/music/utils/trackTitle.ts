import type { LinkedSong } from '~/features/song-music/types'

interface NamedTrack {
  filename: string
  title?: string | null
  song?: LinkedSong | null
}

/** What a track is called: its song's title, the file's own, or its name. */
export function trackTitle({ song, title, filename }: NamedTrack): string {
  return song?.title ?? (title || filename)
}
