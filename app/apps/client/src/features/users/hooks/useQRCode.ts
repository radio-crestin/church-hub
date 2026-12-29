import { useState } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'

/** A long link's code has many more squares: drawn larger, so a camera tells them apart. */
const LONG_LINK = 200
const widthOf = (url: string) => (url.length > LONG_LINK ? 320 : 256)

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
          width: widthOf(url),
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
