import { useQuery } from '@tanstack/react-query'

import { useConnectCloud } from './useCloudDevices'
import { getCloudConnection } from '../service/cloudDevicesApi'

export const CLOUD_CONNECTION_KEY = ['sync', 'cloud', 'connection']

/**
 * A link that works from anywhere needs the church on Church Hub Cloud:
 * whether it is, read the same way on the church computer and on a phone,
 * and pushed when it changes. Someone already signed in there isn't asked
 * to connect: making the link connects the church first (`connectFirst`).
 */
export function useCloudForLinks() {
  const { data, isLoading } = useQuery({
    queryKey: CLOUD_CONNECTION_KEY,
    queryFn: getCloudConnection,
  })
  const connect = useConnectCloud()
  // Not readable (the church computer is away): making the link says why.
  const isConnected = data?.connected ?? true
  const canConnect = data?.canConnect ?? false
  const connectsWithLink = !isConnected && canConnect && data?.signedIn === true

  const connectFirst = async () => {
    if (!connectsWithLink) return
    try {
      await connect.mutateAsync()
    } catch (error) {
      // Connected from another window meanwhile.
      if ((error as Error).message !== 'already_connected') throw error
    }
  }

  return {
    isLoading,
    isConnected,
    /** On this computer, by this user. */
    canConnect,
    connectsWithLink,
    connectFirst,
    isConnecting: connect.isPending,
  }
}
