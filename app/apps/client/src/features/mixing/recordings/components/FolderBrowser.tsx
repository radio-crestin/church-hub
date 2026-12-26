import { AudioLines, FileMusic, Folder, FolderX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { AiMixingFound } from './AiMixingFound'
import { FolderCrumbs } from './FolderCrumbs'
import { planText } from '../../utils/planText'
import type { BrowseEntry, BrowseResult } from '../types'

interface FolderBrowserProps {
  result: BrowseResult
  onOpen: (path: string) => void
  /** A session, or this folder as stems: read it for the mapping. */
  onPick: (path: string) => void
  /** AI Mixing's recordings in this folder: list them. */
  onAiMixing: (path: string) => void
}

const ICONS = {
  folder: Folder,
  session: FileMusic,
  audio: AudioLines,
  unsupported: FolderX,
} as const

/**
 * The computer's folders, to find a session or a folder of stems: the
 * places, the path as breadcrumbs, then the sessions, folders and audio
 * files in it.
 */
export function FolderBrowser({
  result,
  onOpen,
  onPick,
  onAiMixing,
}: FolderBrowserProps) {
  const { t } = useTranslation('mixing')
  const pick = (entry: BrowseEntry) =>
    entry.kind === 'folder'
      ? onOpen(entry.path)
      : entry.kind === 'session'
        ? onPick(entry.path)
        : undefined
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {result.places.map((place) => (
          <button
            key={place.path}
            type="button"
            onClick={() => onOpen(place.path)}
            className={`h-7 rounded-lg px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:text-sm ${
              place.path === result.path
                ? 'bg-selected text-fg'
                : 'bg-field text-fg-label hover:bg-hover hover:text-fg'
            }`}
          >
            {place.name}
          </button>
        ))}
      </div>
      <FolderCrumbs path={result.path} onOpen={onOpen} />
      {result.aiMixingRecordings > 0 && (
        <AiMixingFound
          label={t('recordings.aiMixing.inFolder', {
            count: result.aiMixingRecordings,
          })}
          onChoose={() => onAiMixing(result.path)}
          testId="mixing-recordings-ai-mixing-folder"
        />
      )}
      {result.audioFiles > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-field px-3 py-2">
          <span className="min-w-0 flex-1 text-sm text-fg-body">
            {t('recordings.import.audioHere', { count: result.audioFiles })}
          </span>
          <Button
            size="sm"
            variant="secondary"
            data-testid="mixing-recordings-import-stems"
            onClick={() => onPick(result.path)}
            className="bg-panel max-md:h-11"
          >
            {t('recordings.import.useStems')}
          </Button>
        </div>
      )}
      <ul
        data-testid="mixing-recordings-import-entries"
        className="flex max-h-80 flex-col overflow-y-auto rounded-lg border border-line scrollbar-thin"
      >
        {result.entries.length === 0 && (
          <li className="px-3 py-3 text-sm text-fg-hint">
            {t('recordings.import.emptyFolder')}
          </li>
        )}
        {result.entries.map((entry) => {
          const Icon = ICONS[entry.kind]
          const opens = entry.kind === 'folder' || entry.kind === 'session'
          return (
            <li
              key={entry.path}
              className="border-b border-line last:border-b-0"
            >
              <button
                type="button"
                disabled={!opens}
                onClick={() => pick(entry)}
                className="flex min-h-10 w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm enabled:hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus max-md:min-h-11"
              >
                <Icon
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-fg-label"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={`truncate ${opens ? 'text-fg-body' : 'text-fg-hint'}`}
                  >
                    {entry.name}
                  </span>
                  {entry.detail && (
                    <span className="text-xs text-fg-hint">
                      {planText(entry.detail, t)}
                    </span>
                  )}
                </span>
                {entry.kind === 'session' && (
                  <span className="shrink-0 text-xs text-fg-label">
                    {t('recordings.import.open')}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
