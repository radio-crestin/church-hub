import { AlertTriangle, Copy, Globe, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { heavyJobErrorText } from '~/utils/heavyJobErrorText'
import { secondaryButton } from './buttonStyles'
import { SyncNowButton } from './SyncNowButton'
import { useAnnounceSyncEnd } from '../hooks/useAnnounceSyncEnd'
import {
  useStopLibraryShare,
  useSyncLibraryShare,
} from '../hooks/useLibraryShares'
import type { LibraryShare } from '../types'

interface ShareStatusProps {
  share: LibraryShare
  onEdit: () => void
}

/** A share: its link to copy, its state; change it, publish again or stop. */
export function ShareStatus({ share, onEdit }: ShareStatusProps) {
  const { t, i18n } = useTranslation('songDiscovery')
  const { showToast } = useToast()
  const sync = useSyncLibraryShare()
  const stop = useStopLibraryShare()
  const syncing = share.syncing || sync.isPending
  useAnnounceSyncEnd(share.name, share.syncing, share.lastError)

  const fail = (error: Error) =>
    showToast(t('songSources.share.failed', { error: error.message }), 'error')

  const copy = async (url: string | null | undefined) => {
    if (!url) return
    await navigator.clipboard.writeText(url)
    showToast(t('songSources.publish.copied'), 'success')
  }
  // Its web page, once the church is named and the songs are out.
  const pageUrl = share.manifestUrl ? share.pageUrl : null

  return (
    <div
      className="space-y-2 rounded-lg border border-line bg-panel px-3 py-3"
      data-testid="library-share"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-sm font-medium text-fg">
          {share.name}
          <span className="ml-2 text-xs font-normal text-fg-hint">
            {share.listed
              ? t('songSources.share.inCatalog')
              : t('songSources.share.unlisted')}
          </span>
        </p>
        <p className="text-xs text-fg-hint">
          {t('songSources.publish.songs', { count: share.songCount })} ·{' '}
          {share.syncing
            ? t('songSources.publish.syncing')
            : share.lastSyncedAt
              ? t('songSources.publish.syncedAt', {
                  time: new Date(share.lastSyncedAt).toLocaleString(
                    i18n.language,
                  ),
                })
              : t('songSources.publish.notSynced')}
        </p>
      </div>
      {share.manifestUrl && (
        <p
          className="break-all rounded-md bg-field px-2 py-1 font-mono text-xs text-fg-body"
          data-testid="library-share-link"
        >
          {share.manifestUrl}
        </p>
      )}
      {pageUrl && (
        <p className="flex items-center gap-1.5 text-xs text-fg-label">
          <Globe strokeWidth={2} className="h-3 w-3 shrink-0" />
          <a
            href={pageUrl}
            target="_blank"
            rel="noreferrer"
            className="break-all underline decoration-line underline-offset-2 hover:decoration-fg"
            data-testid="library-share-page"
          >
            {pageUrl}
          </a>
        </p>
      )}
      {share.lastError && !share.syncing && (
        <p className="flex items-start gap-1.5 text-xs text-fg-body">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {heavyJobErrorText(share.lastError)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => copy(share.manifestUrl)}
          disabled={!share.manifestUrl}
          className={secondaryButton}
        >
          <Copy className="h-4 w-4" />
          {t('songSources.publish.copyLink')}
        </button>
        {pageUrl && (
          <button
            type="button"
            onClick={() => copy(pageUrl)}
            className={secondaryButton}
            data-testid="library-share-copy-page"
          >
            <Globe className="h-4 w-4" />
            {t('songSources.share.copyPage')}
          </button>
        )}
        <button type="button" onClick={onEdit} className={secondaryButton}>
          <Pencil className="h-4 w-4" />
          {t('songSources.share.edit')}
        </button>
        <SyncNowButton
          syncing={syncing}
          onSync={() => sync.mutateAsync(share.id).catch(fail)}
        />
        <button
          type="button"
          onClick={() => stop.mutateAsync(share.id).catch(fail)}
          disabled={stop.isPending}
          className={secondaryButton}
        >
          <Trash2 className="h-4 w-4" />
          {t('songSources.share.stop')}
        </button>
      </div>
    </div>
  )
}
