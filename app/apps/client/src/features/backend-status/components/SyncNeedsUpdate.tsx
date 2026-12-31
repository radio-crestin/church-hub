import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * On the updates page while this version is too old to sync: why the update
 * matters, or, when none is offered yet, that the changes are safe until one is.
 */
export function SyncNeedsUpdate({ hasUpdate }: { hasUpdate: boolean }) {
  const { t } = useTranslation('sidebar')
  return (
    <p
      className="mt-3 flex items-start gap-2 border-t border-line pt-3 text-xs text-fg-label"
      data-testid="sync-needs-update"
    >
      <AlertTriangle
        strokeWidth={1.75}
        className="mt-px h-3.5 w-3.5 shrink-0 text-warning"
      />
      {t(`backendStatus.update.${hasUpdate ? 'install' : 'notOffered'}`)}
    </p>
  )
}
