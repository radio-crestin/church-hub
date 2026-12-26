import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { SyncChangeKind } from '../service'

interface SyncUpdateBadgeProps {
  changeKind: SyncChangeKind
}

const WARNINGS = {
  conflict: 'conflict',
  two_versions: 'twoVersions',
} as const

/**
 * Small list-row label for entities changed on another device. `conflict`
 * (a local unsynced edit was overwritten by a newer remote version) and
 * `two_versions` (both are kept, to choose from) get a warning colour;
 * every other kind reads as a plain "Updated" hint.
 */
export function SyncUpdateBadge({ changeKind }: SyncUpdateBadgeProps) {
  const { t } = useTranslation('common')
  const label =
    changeKind === 'conflict' || changeKind === 'two_versions'
      ? WARNINGS[changeKind]
      : 'updated'
  const isWarning = label !== 'updated'

  return (
    <span
      data-tooltip={t(`sync.${label}Tooltip`)}
      className={`inline-flex items-center gap-1 text-xs font-medium ${
        isWarning ? 'text-warning' : 'text-fg-hint'
      }`}
    >
      {isWarning ? (
        <AlertTriangle strokeWidth={2} className="w-3 h-3" />
      ) : (
        <RefreshCw strokeWidth={2} className="w-3 h-3" />
      )}
      {t(`sync.${label}Badge`)}
    </span>
  )
}
