import { Loader2, Music, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMusicFiles } from '~/features/music/hooks/useMusicFiles'
import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import { Input } from '~/ui/input'

interface MusicFilePickerModalProps {
  onPick: (fileId: number) => void
  onClose: () => void
}

/** Picks a music file of the library for a song, searched by its name. */
export function MusicFilePickerModal({
  onPick,
  onClose,
}: MusicFilePickerModalProps) {
  const { t } = useTranslation('music')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  const query = useDebouncedValue(search.trim(), 250).debouncedValue
  const { data: files, isLoading } = useMusicFiles({
    search: query || undefined,
  })

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      data-testid="music-file-picker"
      aria-label={t('songs.picker.title')}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose()
      }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] p-0 rounded-xl border border-line bg-panel shadow-popover backdrop:bg-black/50"
    >
      <div className="flex h-[min(36rem,calc(100dvh-2rem))] flex-col">
        <div className="flex items-center justify-between gap-3 p-4 pb-3">
          <h2 className="text-base font-semibold text-fg">
            {t('songs.picker.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('songs.picker.close')}
            className="flex h-8 w-8 touch:h-11 touch:w-11 items-center justify-center rounded-lg text-fg-label hover:bg-hover hover:text-fg"
          >
            <X className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>
        <div className="px-4 pb-3">
          <Input
            inputMode="search"
            value={search}
            aria-label={t('songs.picker.search')}
            placeholder={t('songs.picker.search')}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin border-t border-line p-2">
          {isLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-fg-hint" />
            </div>
          ) : !files?.length ? (
            <p className="py-6 text-center text-sm text-fg-hint">
              {t(query ? 'songs.picker.empty' : 'songs.picker.emptyLibrary')}
            </p>
          ) : (
            files.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => onPick(file.id)}
                data-testid="music-file-option"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-fg hover:bg-hover focus:bg-hover focus:outline-none"
              >
                <Music
                  className="h-4 w-4 shrink-0 text-fg-label"
                  strokeWidth={1.5}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{file.filename}</span>
                  {file.song && (
                    <span className="block truncate text-xs text-fg-hint">
                      {t('songs.picker.linked', { title: file.song.title })}
                    </span>
                  )}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </dialog>
  )
}
