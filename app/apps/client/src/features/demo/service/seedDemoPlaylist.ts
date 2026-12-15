import enMusic from '~/i18n/locales/en/music.json'
import roMusic from '~/i18n/locales/ro/music.json'
import { detectSystemLanguage } from '~/service/locale'
import { demoApi } from './demoApi'
import type { DemoOptions } from '../utils/readDemoOptions'

const PLAYLIST_NAMES = { en: enMusic.demo.playlist, ro: roMusic.demo.playlist }

/**
 * A playlist of the demo's music library (the sample hymns its server
 * seeds), in the visitor's language, so its Music page has one to open.
 */
export async function seedDemoPlaylist(options: DemoOptions): Promise<void> {
  const language =
    options.language === 'system' ? detectSystemLanguage() : options.language
  const playlist = await demoApi<{ id: number }>('/api/music/playlists', {
    name: PLAYLIST_NAMES[language === 'ro' ? 'ro' : 'en'],
  })
  const files = await demoApi<{ id: number }[]>('/api/music/files')
  for (const { id } of files) {
    await demoApi(`/api/music/playlists/${playlist.id}/items`, { fileId: id })
  }
}
