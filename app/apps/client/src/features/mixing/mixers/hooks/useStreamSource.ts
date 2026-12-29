import { useObsSound } from '~/features/livestream/hooks/useObsSound'
import { usePermissions } from '~/provider/permissions-provider'

/** What people hear at home, once OBS plays it: the console itself, or a virtual mixer by its id; null while OBS plays neither. */
export function useStreamSource(): 'console' | { mixerId: string } | null {
  const { hasPermission } = usePermissions()
  const { data: stream } = useObsSound(hasPermission('mixing.view')).sound
  if (!stream?.obsConnected) return null
  if (stream.source === 'mixer') return 'console'
  return stream.source === 'church-hub' && stream.mixer
    ? { mixerId: stream.mixer }
    : null
}
