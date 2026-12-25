import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import type { HlsTestResult } from '../types'

/** What the bucket's test found: a refusal, or whether watch pages can play from it. */
export function StorageTestResult({ result }: { result: HlsTestResult }) {
  const { t } = useTranslation('livestream')
  const { success, error, watchPage, hubOrigin } = result
  const ready = success && (!watchPage || watchPage === 'ready')

  return (
    <p
      role="status"
      data-testid="hls-test-result"
      data-watch-page={watchPage}
      className="flex min-w-0 basis-full items-start gap-1.5 text-sm text-fg-body sm:basis-0 sm:grow"
    >
      <span className="flex h-5 items-center">
        <SettingsStatusDot tone={ready ? 'ok' : 'error'} />
      </span>
      <span className="min-w-0 break-words">
        {success
          ? watchPage
            ? t(`hls.storage.watchPage.${watchPage}`, { origin: hubOrigin })
            : t('hls.storage.testOk')
          : t('hls.storage.testFailed', { error })}
      </span>
    </p>
  )
}
