import { Keyboard } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'
import { Button } from '~/ui/button'
import { createLogger } from '~/utils/logger'
import { useCameraBehindPage } from '../hooks/useCameraBehindPage'
import { cancelPairingScan } from '../service/cancelPairingScan'
import { isScanCancelled } from '../service/isScanCancelled'
import { scanPairingCode } from '../service/scanPairingCode'

const logger = createLogger('pairing')

interface PairingCameraProps {
  /** The link read from the code. */
  onScanned: (link: string) => void
  /** Back to typing the address, with why when the camera couldn't scan. */
  onClose: (note?: string) => void
}

/**
 * The camera, full screen and live, reading the computer's pairing code at
 * once; "Type the address" at the bottom leaves it for the address field.
 * Always dark: it sits on the camera's picture, whatever the app's theme.
 */
export function PairingCamera({ onScanned, onClose }: PairingCameraProps) {
  const { t } = useTranslation('settings')
  useCameraBehindPage()

  useEffect(() => {
    let open = true
    scanPairingCode()
      .then((link) => {
        if (!open) return
        if (link) onScanned(link)
        else onClose(t('sections.apiUrl.errors.cameraDenied'))
      })
      .catch((error) => {
        if (!open || isScanCancelled(error)) return
        logger.error('QR scan failed', error)
        onClose(t('sections.apiUrl.errors.scanFailed'))
      })
    return () => {
      open = false
      void cancelPairingScan()
    }
  }, [onScanned, onClose, t])

  return createPagePortal(
    <div
      data-testid="pairing-camera"
      data-camera-screen
      className="dark fixed inset-0 z-50 flex flex-col justify-between text-fg"
    >
      <p className="bg-app/80 px-6 pb-4 pt-[calc(env(safe-area-inset-top)+1rem)] text-center text-base">
        {t('sections.apiUrl.camera.hint')}
      </p>
      <div
        aria-hidden
        className="mx-auto aspect-square w-2/3 max-w-xs rounded-2xl border-2 border-fg"
      />
      <div className="bg-app/80 px-6 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <Button
          variant="secondary"
          size="lg"
          onClick={() => onClose()}
          className="w-full"
          data-testid="pairing-camera-type"
        >
          <Keyboard strokeWidth={1.5} className="h-5 w-5" />
          {t('sections.apiUrl.camera.typeAddress')}
        </Button>
      </div>
    </div>,
    document.body,
  )
}
