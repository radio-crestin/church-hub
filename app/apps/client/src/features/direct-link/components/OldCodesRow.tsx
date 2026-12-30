import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal/ConfirmModal'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { useOldSignIns } from '../hooks/useOldSignIns'

const logger = createLogger('direct-link')

/**
 * Settings › Phones: the codes and links from before the network was
 * encrypted, which someone there may have copied, and one button that ends
 * them all. Nothing once there are none.
 */
export function OldCodesRow() {
  const { t, i18n } = useTranslation('settings')
  const { showToast } = useToast()
  const { oldSignIns, stop, isStopping } = useOldSignIns()
  const [isAsking, setIsAsking] = useState(false)
  if (!oldSignIns?.count) return null

  const lastUse = oldSignIns.lastUsedAt
    ? t('sections.phones.oldCodes.lastUsed', {
        date: new Date(oldSignIns.lastUsedAt).toLocaleDateString(
          i18n.language,
          { day: 'numeric', month: 'long' },
        ),
      })
    : t('sections.phones.oldCodes.notUsed')

  const stopAll = async () => {
    try {
      await stop()
      showToast(t('sections.phones.oldCodes.stopped'), 'success')
    } catch (error) {
      logger.error('The old codes were not stopped', error)
      showToast(t('sections.phones.oldCodes.failed'), 'error')
    }
    setIsAsking(false)
  }

  return (
    <div
      data-testid="old-codes"
      className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg-body">
          {t('sections.phones.oldCodes.title')}
        </p>
        <p className="mt-1 text-sm text-fg-hint">
          {t('sections.phones.oldCodes.description')} {lastUse}
        </p>
      </div>
      <Button
        variant="secondary"
        onClick={() => setIsAsking(true)}
        data-testid="old-codes-stop"
        className="shrink-0"
      >
        {t('sections.phones.oldCodes.stop')}
      </Button>
      <ConfirmModal
        isOpen={isAsking}
        title={t('sections.phones.oldCodes.confirmTitle')}
        message={t('sections.phones.oldCodes.confirm')}
        confirmLabel={t('sections.phones.oldCodes.stop')}
        onConfirm={() => void stopAll()}
        onCancel={() => setIsAsking(false)}
        variant="danger"
        isLoading={isStopping}
        testId="old-codes-confirm"
      />
    </div>
  )
}
