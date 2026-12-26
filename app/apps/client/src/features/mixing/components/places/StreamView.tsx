import { useSearch } from '@tanstack/react-router'

import { PlacesColumn } from './PlacesColumn'
import { BroadcastPlace } from '../../broadcast/components/BroadcastPlace'
import { BroadcastView } from '../../broadcast/components/BroadcastView'
import { HostFxPlace } from '../../hostfx/components/HostFxPlace'
import { VirtualMixerContext } from '../../mixers/virtual/context/VirtualMixerContext'
import { CamerasPlace } from '../../obs/components/CamerasPlace'
import type { StreamPlace } from '../../types'

interface StreamViewProps {
  /** A place opened full width: the broadcast mix's desk. */
  place: StreamPlace | undefined
  /** Opens a place full width, or back to the column. */
  onPlace: (place: StreamPlace | undefined) => void
  /** Opens the effects browser beside the view (a sheet on a phone). */
  onBrowse: () => void
}

/** Stream: the cameras lined up with the sound, the effects this computer adds to the broadcast (Host FX), and the broadcast's own mix. */
export function StreamView({ place, onPlace, onBrowse }: StreamViewProps) {
  const { mixer } = useSearch({ from: '/mixing/' })
  if (place === 'broadcast') {
    return (
      <VirtualMixerContext value={mixer ?? null}>
        <BroadcastView onBack={() => onPlace(undefined)} />
      </VirtualMixerContext>
    )
  }
  return (
    <PlacesColumn testId="mixing-stream">
      <CamerasPlace />
      <HostFxPlace onBrowse={onBrowse} />
      <BroadcastPlace onOpen={() => onPlace('broadcast')} />
    </PlacesColumn>
  )
}
