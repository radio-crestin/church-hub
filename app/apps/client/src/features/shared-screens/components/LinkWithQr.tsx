import { useQRCode } from '~/features/users/hooks'
import { LinkField } from './LinkField'

interface LinkWithQrProps {
  url: string
  /** Names the link and its QR code for screen readers. */
  label: string
  qrAlt: string
  testId: string
  canOpen?: boolean
}

/** A new link: its QR code to scan from here, beside the link to copy. */
export function LinkWithQr({
  url,
  label,
  qrAlt,
  testId,
  canOpen,
}: LinkWithQrProps) {
  const { qrDataUrl } = useQRCode(url)
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      {qrDataUrl ? (
        <img
          src={qrDataUrl}
          alt={qrAlt}
          data-testid={`${testId}-qr`}
          data-url={url}
          className="size-32 shrink-0 rounded-lg bg-white"
        />
      ) : (
        <div className="size-32 shrink-0 rounded-lg bg-field" />
      )}
      <div className="w-full min-w-0">
        <LinkField url={url} label={label} testId={testId} canOpen={canOpen} />
      </div>
    </div>
  )
}
