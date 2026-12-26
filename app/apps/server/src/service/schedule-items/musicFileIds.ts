import type { MusicItemConfig } from './types'
import { getFileById, getFiles, getPlaylistById } from '../music'

/** The tracks a music item plays, in its folder's or playlist's order or as picked. */
export function musicFileIds(config: MusicItemConfig): number[] {
  if (config.source === 'folder') {
    return getFiles({ folderId: config.folderId }).map((file) => file.id)
  }
  if (config.source === 'playlist') {
    const playlist = getPlaylistById(config.playlistId)
    return playlist?.items.map((item) => item.fileId) ?? []
  }
  return config.fileIds.filter((id) => getFileById(id) !== null)
}
