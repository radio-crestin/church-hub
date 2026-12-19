import { Lock, LockOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'
import { useMixingSafety } from '../../hooks/useMixingSafety'

interface SafetyBadgeProps {
  onOpenSetup: () => void
}

/** "Preacher protected" with a lock, or a quiet note that no preacher's channel is chosen yet. */
export function SafetyBadge({ onOpenSetup }: SafetyBadgeProps) {
  const { t } = useTranslation('mixing')
  const { data: safety } = useMixingSafety()
  const isProtected = (safety?.preacherChannel ?? null) !== null
  const Icon = isProtected ? Lock : LockOpen
  const label = isProtected ? t('bar.protected') : t('bar.notProtected')
  const infoProps = useInfo(
    isProtected ? t('bar.protectedInfo') : t('bar.notProtectedInfo'),
  )
  if (!safety) return null

  return (
    <button
      type="button"
      onClick={onOpenSetup}
      data-testid="mixing-safety"
      data-protected={isProtected}
      aria-label={label}
      {...infoProps}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm text-fg-label hover:bg-hover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11 max-md:min-w-11 max-md:justify-center"
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
      <span className="max-2xl:sr-only">{label}</span>
    </button>
  )
}
