import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  isServiceUnreachable,
  ServiceUnreachableText,
} from '~/features/backend-status'

/** Why a device's access wasn't removed, in the dialog that tried: it stays open to try again. */
export function CloudDeviceRevokeFailure({ error }: { error: Error }) {
  const { t } = useTranslation('settings')
  if (isServiceUnreachable(error)) return <ServiceUnreachableText />
  return (
    <p
      className="mt-2 flex items-start gap-1.5 text-xs text-fg"
      role="alert"
      data-testid="cloud-device-revoke-failed"
    >
      <AlertTriangle
        strokeWidth={2}
        className="mt-0.5 h-3 w-3 shrink-0 text-fg-label"
      />
      {t('sections.cloudDevices.revokeFailed')}
    </p>
  )
}
