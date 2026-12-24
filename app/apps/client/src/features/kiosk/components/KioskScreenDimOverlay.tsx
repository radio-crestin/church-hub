import { useTranslation } from 'react-i18next'

interface KioskScreenDimOverlayProps {
  onDismiss: () => void
}

/**
 * Full-screen black overlay for kiosk mode when WebSocket disconnects
 * Tapping anywhere dismisses the overlay
 */
export function KioskScreenDimOverlay({
  onDismiss,
}: KioskScreenDimOverlayProps) {
  const { t } = useTranslation('presentation')
  const handleInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onDismiss()
  }

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black cursor-pointer"
      onClick={handleInteraction}
      onTouchStart={handleInteraction}
      aria-label={t('displayControls.dim')}
      data-tooltip=""
      role="button"
      tabIndex={0}
    />
  )
}
