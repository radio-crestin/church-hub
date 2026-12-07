import { useQuery } from '@tanstack/react-query'

import { useMixerConfig } from './useMixerConfig'
import { testMixerConnection } from '../service/mixer'

const CONNECTION_CHECK_INTERVAL_MS = 5000
const RECONNECT_RETRY_INTERVAL_MS = 1000

/**
 * Whether the enabled mixer answers: checked every 5 s while it does, every
 * second while it doesn't. Never connected while the mixer is off. One check
 * serves every component showing it.
 */
export function useMixerConnectionStatus() {
  const { config } = useMixerConfig()
  const isEnabled = config?.isEnabled ?? false
  const host = config?.host

  const { data: isConnected = false } = useQuery({
    queryKey: ['livestream', 'mixer', 'connection', host],
    queryFn: () =>
      testMixerConnection()
        .then((result) => result.success)
        .catch(() => false),
    enabled: isEnabled && !!host,
    refetchInterval: (query) =>
      query.state.data
        ? CONNECTION_CHECK_INTERVAL_MS
        : RECONNECT_RETRY_INTERVAL_MS,
    // The operator is often in OBS while the stream runs.
    refetchIntervalInBackground: true,
  })

  return { isEnabled, isConnected: isEnabled && !!host && isConnected }
}
