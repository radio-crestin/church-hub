import { Check, CircleAlert, Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatBytes } from '~/features/mixing/recordings/utils/formatBytes'
import { useMovingBackground } from '../hooks/useMovingBackground'

interface MovingBackgroundStatusProps {
  /** The moving background's name, or null for a theme without one. */
  name: string | null
  /** Only what the operator waits for or must act on: on its way, or failed. */
  onlyProblems?: boolean
}

const ICON = { size: 14, strokeWidth: 1.75, className: 'flex-none' }

/**
 * Whether a theme's moving background is on the church PC: how large it is
 * to download, how far it is, there, or failed. Nothing for another theme.
 */
export function MovingBackgroundStatus({
  name,
  onlyProblems = false,
}: MovingBackgroundStatusProps) {
  const { t, i18n } = useTranslation('presentation')
  const state = useMovingBackground(name)
  if (!state) return null

  const { status, size, progress } = state
  if (onlyProblems && (status === 'ready' || status === 'online')) return null
  const percent = Math.round(progress * 100)

  return (
    <span
      data-testid="moving-background-status"
      data-status={status}
      className={`flex h-4 min-w-0 items-center gap-1.5 text-xs ${
        status === 'failed' ? 'text-danger' : 'text-fg-hint'
      }`}
    >
      {status === 'ready' && <Check {...ICON} aria-hidden />}
      {status === 'online' && (
        <Download {...ICON} aria-label={t('templates.moving.download')} />
      )}
      {status === 'failed' && <CircleAlert {...ICON} aria-hidden />}
      {status === 'downloading' && (
        <span
          role="progressbar"
          aria-label={t('templates.moving.downloading', { percent })}
          aria-valuenow={percent}
          className="h-1 w-12 flex-none overflow-hidden rounded-full bg-line-strong"
        >
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${percent}%` }}
          />
        </span>
      )}
      <span className="truncate tabular-nums">
        {status === 'online'
          ? formatBytes(size, i18n.language)
          : t(`templates.moving.${status}`, { percent })}
      </span>
    </span>
  )
}
