import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button/Button'
import { useObsSyncAction } from '../hooks/useObsSyncAction'
import type { ObsStatus } from '../types'

/** OBS isn't connected: Livestream's connection, with a way to connect it or to its settings. */
export function ObsConnectPrompt({
  connection,
}: {
  connection: ObsStatus['connection']
}) {
  const { t } = useTranslation('mixing')
  const { hasPermission } = usePermissions()
  const connect = useObsSyncAction('obs_connect')
  return (
    <div
      data-testid="obs-sync-not-connected"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-field px-3 py-3"
    >
      <p className="min-w-0 flex-1 basis-64 text-sm text-fg-body">
        {t('cameras.notConnected', {
          address: `${connection.host}:${connection.port}`,
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          to="/settings/livestream/obs"
          className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-fg-label hover:bg-hover hover:text-fg sm:h-9"
        >
          {t('cameras.obsSettings')}
        </Link>
        {hasPermission('mixing.setup') && (
          <Button
            onClick={() => connect.mutate({})}
            disabled={connect.isPending}
            className="h-11 sm:h-9"
          >
            {t('cameras.connect')}
          </Button>
        )}
      </div>
      {connect.error && (
        <p role="alert" className="w-full text-sm text-fg-body">
          {connect.error.message}
        </p>
      )}
    </div>
  )
}
