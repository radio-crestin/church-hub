import { ScanLine } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { PairingCamera } from './PairingCamera'

interface ScanPairingCodeButtonProps {
  /** The link read from the code. */
  onScanned: (url: string) => void
  /** The camera was refused or the scan failed. */
  onError: (message: string) => void
  disabled?: boolean
  /** Opens the camera at once, as the phone's Connect screen does. */
  scanAtStart?: boolean
}

/** "Scan the QR code": the camera, full screen, on the computer's pairing code. */
export function ScanPairingCodeButton({
  onScanned,
  onError,
  disabled,
  scanAtStart = false,
}: ScanPairingCodeButtonProps) {
  const { t } = useTranslation('settings')
  const [isScanning, setIsScanning] = useState(scanAtStart)
  // Left with the phone's Back, the page comes back without the camera on.
  useEffect(() => () => setIsScanning(false), [])

  const scanned = useCallback(
    (link: string) => {
      setIsScanning(false)
      onScanned(link)
    },
    [onScanned],
  )
  const closed = useCallback(
    (note?: string) => {
      setIsScanning(false)
      if (note) onError(note)
    },
    [onError],
  )

  return (
    <>
      <Button
        type="button"
        size="lg"
        onClick={() => setIsScanning(true)}
        disabled={disabled || isScanning}
        className="w-full"
        data-testid="scan-pairing-code"
      >
        <ScanLine strokeWidth={1.5} className="h-5 w-5" />
        {t('sections.apiUrl.scan')}
      </Button>
      {isScanning && <PairingCamera onScanned={scanned} onClose={closed} />}
    </>
  )
}
