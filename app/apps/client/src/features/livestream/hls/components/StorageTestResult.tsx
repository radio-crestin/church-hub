import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { Button } from '~/ui/button/Button'
import type { HlsTestResult } from '../types'

interface StorageTestResultProps {
  result: HlsTestResult
  /** Saves the form with the public address the test found to work. */
  onUseAddress: (address: string) => void
  isSaving: boolean
}

/**
 * What the bucket's test found: a refusal, whether watch pages can play from
 * it, or the public address it should have.
 */
export function StorageTestResult({
  result,
  onUseAddress,
  isSaving,
}: StorageTestResultProps) {
  const { t } = useTranslation('livestream')
  const { success, error, watchPage, hubOrigin, publicAddress } = result
  const ready = success && (!watchPage || watchPage === 'ready')

  return (
    <div
      role="status"
      data-testid="hls-test-result"
      data-watch-page={watchPage}
      className="flex min-w-0 basis-full items-start gap-1.5 text-sm text-fg-body sm:basis-0 sm:grow"
    >
      <span className="flex h-5 items-center">
        <SettingsStatusDot tone={ready ? 'ok' : 'error'} />
      </span>
      <div className="min-w-0 space-y-2">
        <p className="[overflow-wrap:anywhere]">
          {success
            ? watchPage
              ? t(`hls.storage.watchPage.${watchPage}`, {
                  origin: hubOrigin,
                  address: publicAddress,
                })
              : t('hls.storage.testOk')
            : t('hls.storage.testFailed', { error })}
        </p>
        {publicAddress && (
          <Button
            type="button"
            size="sm"
            onClick={() => onUseAddress(publicAddress)}
            disabled={isSaving}
          >
            {t('hls.storage.saveWithAddress')}
          </Button>
        )}
      </div>
    </div>
  )
}
