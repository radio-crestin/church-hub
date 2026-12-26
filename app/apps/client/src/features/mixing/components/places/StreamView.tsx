import { useSearch } from '@tanstack/react-router'

import { PlacesColumn } from './PlacesColumn'
import { BroadcastPlace } from '../../broadcast/components/BroadcastPlace'
import { HostFxPlace } from '../../hostfx/components/HostFxPlace'
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { VIRTUAL_MIXER } from '../../mixers/types'
import { CamerasPlace } from '../../obs/components/CamerasPlace'

interface StreamViewProps {
  /** Opens the effects browser beside the view (a sheet on a phone). */
  onBrowse: () => void
}

/** Stream: the cameras lined up with the sound, the effects this computer adds to the broadcast (Host FX), and the broadcast's own mix, whose desk is the virtual mixer's. */
export function StreamView({ onBrowse }: StreamViewProps) {
  const { open } = useOpenMixer()
  return (
    <PlacesColumn testId="mixing-stream">
      <CamerasPlace />
      <HostFxPlace onBrowse={onBrowse} />
      <BroadcastPlace onOpen={() => open(VIRTUAL_MIXER)} />
    </PlacesColumn>
  )
}
