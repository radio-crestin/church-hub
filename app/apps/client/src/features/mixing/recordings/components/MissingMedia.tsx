import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'

interface MissingMediaProps {
  missing: { ref: string; tracks: string[] }[]
  onAddFolder: (path: string) => void
}

/** The audio files the session can't find, and a folder to look in for them. */
export function MissingMedia({ missing, onAddFolder }: MissingMediaProps) {
  const { t } = useTranslation('mixing')
  const [folder, setFolder] = useState('')
  if (missing.length === 0) return null
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
      <h4 className="text-sm font-medium text-fg">
        {t('recordings.import.missing', { count: missing.length })}
      </h4>
      <ul className="flex max-h-32 flex-col gap-0.5 overflow-y-auto text-xs text-fg-hint scrollbar-thin">
        {missing.map((file) => (
          <li key={file.ref} className="truncate">
            {file.ref}
            {file.tracks.length > 0 && ` · ${file.tracks.join(', ')}`}
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (folder.trim()) onAddFolder(folder.trim())
          setFolder('')
        }}
      >
        <input
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          placeholder={t('recordings.import.mediaFolderPlaceholder')}
          aria-label={t('recordings.import.mediaFolder')}
          className="h-9 min-w-0 flex-1 rounded-[10px] bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
        />
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          disabled={!folder.trim()}
          className="h-9 max-md:h-11"
        >
          {t('recordings.import.addFolder')}
        </Button>
      </form>
    </div>
  )
}
