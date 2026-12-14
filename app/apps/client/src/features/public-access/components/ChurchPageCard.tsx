import { type TFunction } from 'i18next'
import { Globe } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { PublicAccessEditor } from './PublicAccessEditor'
import { usePublicPage } from '../hooks/usePublicPage'
import type { PublicPageStatus } from '../service/publicAccess'

interface ChurchPageCardProps {
  /** May choose what the church page shows (users.edit). */
  canEdit: boolean
}

/** One line saying what anyone sees today. */
function summarize(status: PublicPageStatus, t: TFunction): string {
  const { songs, programIds } = status.access
  const parts = [
    songs &&
      (songs.categoryIds === null
        ? t('sections.publicAccess.summary.allSongs')
        : t('sections.publicAccess.summary.categories', {
            count: songs.categoryIds.length,
          })),
    programIds.length > 0 &&
      t('sections.publicAccess.summary.programs', { count: programIds.length }),
  ].filter(Boolean)
  return parts.length > 0
    ? parts.join(' · ')
    : t('sections.publicAccess.summary.nothing')
}

/**
 * The church's page on the web, above the users: not an account (no
 * sign-in, no devices), but what anyone sees there. Its content is chosen
 * here; nothing is public until then.
 */
export function ChurchPageCard({ canEdit }: ChurchPageCardProps) {
  const { t } = useTranslation('settings')
  const { data: status } = usePublicPage()
  const [editing, setEditing] = useState(false)
  if (!status) return null
  const summary = summarize(status, t)
  const named = status.pageUrl !== null

  return (
    <div
      className="rounded-xl border border-line bg-panel p-4"
      data-testid="church-page-card"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-field">
          <Globe strokeWidth={1.5} className="h-4 w-4 text-fg-label" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-medium text-fg">
            {t('sections.publicAccess.title')}
          </h4>
          <p className="text-xs text-fg-hint">
            {t('sections.publicAccess.description')}
          </p>
          <p
            className="mt-1 text-xs text-fg-label"
            data-testid="church-page-card-summary"
          >
            {summary}
          </p>
          {named ? (
            <a
              href={status.pageUrl ?? undefined}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block break-all text-xs text-fg-label underline decoration-line underline-offset-2 hover:decoration-fg"
              data-testid="church-page-card-page"
            >
              {status.pageUrl}
            </a>
          ) : (
            <p className="mt-1 text-xs text-fg-hint">
              {status.connected
                ? t('sections.publicAccess.nameFirst')
                : t('sections.publicAccess.cloudFirst')}
            </p>
          )}
          {status.lastError && named && (
            <p role="alert" className="mt-1 text-xs font-medium text-fg">
              {t('sections.publicAccess.publishFailed')}
            </p>
          )}
        </div>
        {canEdit && named && !editing && (
          <Button
            size="sm"
            variant="secondary"
            className="max-md:min-h-11"
            onClick={() => setEditing(true)}
            data-testid="church-page-card-edit"
          >
            {t('sections.publicAccess.choose')}
          </Button>
        )}
      </div>
      {editing && (
        <PublicAccessEditor
          access={status.access}
          onDone={() => setEditing(false)}
        />
      )}
    </div>
  )
}
