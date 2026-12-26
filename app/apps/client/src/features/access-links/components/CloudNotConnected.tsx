import { useTranslation } from 'react-i18next'

import { useConnectCloud } from '~/features/cloud-devices'
import { Button } from '~/ui/button/Button'
import { useToast } from '~/ui/toast'

/**
 * A link that works from anywhere goes through Church Hub Cloud: until
 * this computer is connected, say so, and offer to connect it or to make
 * the link for the church network only. Elsewhere (a phone) it says where
 * to connect: nobody has signed in on the church computer yet.
 */
export function CloudNotConnected({
  canConnect,
  onNetworkOnly,
}: {
  canConnect: boolean
  onNetworkOnly: () => void
}) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const connect = useConnectCloud()

  return (
    <div
      className="flex flex-col gap-3 rounded-[10px] border border-line p-3"
      data-testid="access-link-cloud-off"
    >
      <p className="text-sm text-fg-body">
        {t(
          canConnect
            ? 'sections.sharing.access.notConnected'
            : 'sections.cloudDevices.connectThere',
        )}
      </p>
      <div className="flex flex-col gap-2">
        {canConnect && (
          <Button
            variant="secondary"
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
        )}
        <Button
          variant="secondary"
          onClick={onNetworkOnly}
          data-testid="access-link-use-network"
          className="w-full"
        >
          {t('sections.sharing.access.networkOnly')}
        </Button>
      </div>
    </div>
  )
}
