import { useSyncStatus } from '~/features/sync'

/** Whether this computer is on Church Hub Cloud; undefined while not known. */
export function useCloudConnected() {
  const { data: status, isLoading } = useSyncStatus()
  if (isLoading) return { connected: undefined }
  return { connected: status?.transport === 'cloud' && status.cloud !== null }
}
