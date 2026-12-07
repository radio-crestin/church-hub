import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * "Connecting…" before the first frame, "Reconnecting…" over the last one
 * while the link is down: a small card at the bottom, never over the text.
 */
export function ViewerStatus({
  status,
}: {
  status: 'connecting' | 'reconnecting'
}) {
  const { t } = useTranslation('publicApp')
  return (
    <div
      role="status"
      data-testid="shared-screen-status"
      data-status={status}
      className="fixed inset-x-0 bottom-0 z-10 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-none"
    >
      <span className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg shadow-popover">
        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
        {t(`watch.${status}`)}
      </span>
    </div>
  )
}
