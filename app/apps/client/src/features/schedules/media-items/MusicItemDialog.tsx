import { Check, Music } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  useMusicFiles,
  useMusicFolders,
  usePlaylists,
} from '~/features/music/hooks'
import { trackTitle } from '~/features/music/utils'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { ItemDialog } from './ItemDialog'
import { MusicSourceList } from './MusicSourceList'
import { SourceTabs } from './SourceTabs'
import type { MusicItemConfig } from './types'

interface MusicItemDialogProps {
  /** The item's settings when editing one; a new item starts empty. */
  initial?: MusicItemConfig | null
  isSaving: boolean
  onSave: (config: MusicItemConfig) => void
  onClose: () => void
}

/** A music item's settings: a folder, a playlist or picked tracks, in order or shuffled. */
export function MusicItemDialog({
  initial,
  isSaving,
  onSave,
  onClose,
}: MusicItemDialogProps) {
  const { t } = useTranslation('schedules')
  const [source, setSource] = useState(initial?.source ?? 'folder')
  const [folderId, setFolderId] = useState<number | null>(
    initial?.source === 'folder' ? initial.folderId : null,
  )
  const [playlistId, setPlaylistId] = useState<number | null>(
    initial?.source === 'playlist' ? initial.playlistId : null,
  )
  const [fileIds, setFileIds] = useState<number[]>(
    initial?.source === 'tracks' ? initial.fileIds : [],
  )
  const [shuffle, setShuffle] = useState(initial?.shuffle ?? false)
  const [search, setSearch] = useState('')
  const { data: folders = [] } = useMusicFolders()
  const { data: playlists = [] } = usePlaylists()
  const { data: files = [] } = useMusicFiles({
    search: search.trim() || undefined,
    enabled: source === 'tracks',
  })

  const config = ((): MusicItemConfig | null => {
    switch (source) {
      case 'folder':
        return folderId === null ? null : { source, folderId, shuffle }
      case 'playlist':
        return playlistId === null ? null : { source, playlistId, shuffle }
      case 'tracks':
        return fileIds.length === 0 ? null : { source, fileIds, shuffle }
    }
  })()

  const toggleFile = (id: number) =>
    setFileIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    )

  return (
    <ItemDialog
      title={t('mediaItems.music.title')}
      icon={<Music size={16} strokeWidth={1.5} className="text-fg-label" />}
      testId="music-item-dialog"
      canSave={config !== null}
      isSaving={isSaving}
      onSave={() => config && onSave(config)}
      onClose={onClose}
    >
      <SourceTabs
        testId="music-item-source"
        value={source}
        onChange={setSource}
        options={[
          { value: 'folder', label: t('mediaItems.music.folder') },
          { value: 'playlist', label: t('mediaItems.music.playlist') },
          { value: 'tracks', label: t('mediaItems.music.tracks') },
        ]}
      />

      {source === 'folder' ? (
        <MusicSourceList
          sources={folders.map(({ id, name, fileCount }) => ({
            id,
            name,
            trackCount: fileCount,
          }))}
          chosen={folderId}
          onChoose={setFolderId}
          empty={t('mediaItems.music.noFolders')}
        />
      ) : source === 'playlist' ? (
        <MusicSourceList
          sources={playlists.map(({ id, name, itemCount }) => ({
            id,
            name,
            trackCount: itemCount,
          }))}
          chosen={playlistId}
          onChoose={setPlaylistId}
          empty={t('mediaItems.music.noPlaylists')}
        />
      ) : (
        <div className="space-y-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('mediaItems.music.searchTracks')}
            className="w-full h-9 px-3 text-base md:text-sm bg-field border-0 rounded-[10px] text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
          />
          <p className="text-xs text-fg-hint tabular-nums">
            {t('mediaItems.music.picked', { count: fileIds.length })}
          </p>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {files.map((file) => {
              const picked = fileIds.indexOf(file.id)
              return (
                <button
                  key={file.id}
                  type="button"
                  role="checkbox"
                  aria-checked={picked >= 0}
                  onClick={() => toggleFile(file.id)}
                  className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-fg-body hover:bg-hover"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs tabular-nums ${
                      picked >= 0
                        ? 'border-primary bg-primary text-white'
                        : 'border-line-strong'
                    }`}
                  >
                    {picked >= 0 &&
                      (shuffle ? (
                        <Check size={12} strokeWidth={2} />
                      ) : (
                        picked + 1
                      ))}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {trackTitle(file)}
                    {file.artist && (
                      <span className="text-fg-hint"> · {file.artist}</span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <SwitchRow
        label={t('mediaItems.music.shuffle')}
        description={t('mediaItems.music.shuffleDescription')}
        checked={shuffle}
        onCheckedChange={setShuffle}
        testId="music-item-shuffle"
      />
    </ItemDialog>
  )
}
