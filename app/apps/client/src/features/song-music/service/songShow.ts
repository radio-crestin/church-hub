import { fetcher } from '~/utils/fetcher'
import type { SongShowState } from '../types'

interface ApiResponse {
  data?: SongShowState
  error?: string
}

async function songShow(action = ''): Promise<SongShowState> {
  const response = await fetcher<ApiResponse>(
    `/api/music/song-show${action}`,
    action ? { method: 'POST' } : undefined,
  )
  if (!response.data) throw new Error(response.error ?? 'No answer')
  return response.data
}

export const getSongShow = () => songShow()

/** Puts the player's song on the screens, on the slide the music is at. */
export const showPlayerSong = () => songShow('/show')

/** Takes the player's song off the screens; the music plays on. */
export const stopPlayerSong = () => songShow('/stop')
