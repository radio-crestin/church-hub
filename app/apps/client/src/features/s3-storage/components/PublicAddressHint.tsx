import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import type { S3StorageInput } from '../types'
import { publicAddressHint, publicAddressOf } from '../utils/publicAddress'

interface PublicAddressHintProps {
  id: string
  form: S3StorageInput
  onUse: (address: string) => void
}

/** Under the public address: what it lacks and the right one, or where to find it. */
export function PublicAddressHint({ id, form, onUse }: PublicAddressHintProps) {
  const { t } = useTranslation('common')
  const hint = publicAddressHint(form)
  if (!hint) return null
  if (hint !== 'no_bucket') {
    return (
      <p
        id={id}
        data-testid="public-address-hint"
        className={`text-xs ${hint === 'r2' ? 'text-fg-hint' : 'text-warning'}`}
      >
        {t('s3Storage.publicAddressR2')}
      </p>
    )
  }

  const address = publicAddressOf(form) as string
  return (
    <div
      id={id}
      data-testid="public-address-hint"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      <p className="min-w-0 text-sm text-warning [overflow-wrap:anywhere]">
        {t('s3Storage.publicAddressNoBucket', { address })}
      </p>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onUse(address)}
      >
        {t('s3Storage.usePublicAddress')}
      </Button>
    </div>
  )
}
