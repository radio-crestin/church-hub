import { useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'

interface UseQRCodeResult {
  qrDataUrl: string | null
  error: Error | null
  isLoading: boolean
}

export function useQRCode(url: string | null): UseQRCodeResult {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffectOnChange(() => {
    if (!url) {
      setQrDataUrl(null)
      setError(null)
      return
    }

    setIsLoading(true)
    setError(null)

    // The QR encoder (~25 KB) loads with the first code shown.
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(url, {
          width: 256,
          margin: 2,
          color: {
            dark: '#000000',
            light: '#ffffff',
          },
        }),
      )
      .then((dataUrl) => {
        setQrDataUrl(dataUrl)
        setIsLoading(false)
      })
      .catch((err) => {
        setError(err)
        setIsLoading(false)
      })
  }, [url])

  return { qrDataUrl, error, isLoading }
}
