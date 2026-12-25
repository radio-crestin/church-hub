import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useToast } from '~/ui/toast'
import { formatDateTime } from '~/utils/formatDateTime'
import { createLogger } from '~/utils/logger'
import {
  chooseVersion,
  type OtherVersion,
  type VersionedKind,
  type VersionOrigin,
} from './otherVersions'

const logger = createLogger('sync')

interface OtherVersionNoticeProps {
  kind: VersionedKind
  id: number
  versions: OtherVersion[] | undefined
  /** Whether the user may change it: only they choose. */
  canChoose: boolean
}

/**
 * Two devices changed the same part of this song or program before they
 * synced: the newest shows, and one tap shows the other, and back, until
 * someone keeps one.
 */
export function OtherVersionNotice({
  kind,
  id,
  versions,
  canChoose,
}: OtherVersionNoticeProps) {
  const { t, i18n } = useTranslation('common')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const choose = useMutation({
    mutationFn: ({
      versionId,
      choice,
    }: {
      versionId: string
      choice: 'show' | 'keep'
    }) => chooseVersion(kind, id, versionId, choice),
    onError: (error) => {
      logger.error('Version not chosen', error)
      showToast(t('sync.otherVersion.error'), 'error')
    },
    // Someone may have chosen on another device: read it again either way.
    onSettled: () =>
      Promise.all(
        [[kind], [kind === 'songs' ? 'song' : 'schedule', id]].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  })

  const [other] = versions ?? []
  if (!other || !canChoose) return null

  const from = ({ device, savedAt }: VersionOrigin) =>
    [device, formatDateTime(savedAt * 1000, i18n.language)]
      .filter(Boolean)
      .join(', ')
  const pick = (choice: 'show' | 'keep') =>
    choose.mutate({ versionId: other.id, choice })
  return (
    <div
      data-testid="other-version"
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-3 text-sm sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Copy
          strokeWidth={1.5}
          className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
        />
        <div className="min-w-0">
          <p className="font-medium text-fg">{t('sync.otherVersion.title')}</p>
          <p className="text-fg-label">
            {t('sync.otherVersion.body', {
              shown: from(other.shown),
              other: from(other),
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={choose.isPending}
          data-testid="other-version-show"
          onClick={() => pick('show')}
        >
          {t('sync.otherVersion.show')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={choose.isPending}
          data-testid="other-version-keep"
          onClick={() => pick('keep')}
        >
          {t('sync.otherVersion.keep')}
        </Button>
      </div>
    </div>
  )
}
