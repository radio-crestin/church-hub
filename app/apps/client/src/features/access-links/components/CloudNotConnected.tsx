import { useTranslation } from 'react-i18next'

import { useConnectCloud } from '~/features/cloud-devices'
import { Button } from '~/ui/button/Button'
import { useToast } from '~/ui/toast'

/**
 * A link that works from anywhere goes through Church Hub Cloud: until
 * this computer is connected, say so and offer to connect it.
 */
export function CloudNotConnected() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const connect = useConnectCloud()

  return (
    <div
      className="flex flex-col gap-3 rounded-[10px] bg-field p-3"
      data-testid="access-link-cloud-off"
    >
      <p className="text-sm text-fg-body">
        {t('sections.sharing.access.notConnected')}
      </p>
      <Button
        onClick={() =>
          connect.mutate(undefined, {
            onError: (error) =>
              showToast(
                t('sections.cloudDevices.connectFailed', {
                  error: error.message,
                }),
                'error',
              ),
          })
        }
        disabled={connect.isPending}
        className="w-full"
      >
        {connect.isPending
          ? t('sections.cloudDevices.connecting')
          : t('sections.cloudDevices.connect')}
      </Button>
    </div>
  )
}
