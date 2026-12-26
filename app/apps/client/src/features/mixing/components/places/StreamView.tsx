import { useSearch } from '@tanstack/react-router'

import { PlacesColumn } from './PlacesColumn'
import { BroadcastPlace } from '../../broadcast/components/BroadcastPlace'
import { HostFxPlace } from '../../hostfx/components/HostFxPlace'
<<<<<<< HEAD
import { VirtualMixerContext } from '../../mixers/virtual/context/VirtualMixerContext'
=======
import { useOpenMixer } from '../../mixers/hooks/useOpenMixer'
import { VIRTUAL_MIXER } from '../../mixers/types'
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
import { CamerasPlace } from '../../obs/components/CamerasPlace'

interface StreamViewProps {
  /** Opens the effects browser beside the view (a sheet on a phone). */
  onBrowse: () => void
}

<<<<<<< HEAD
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
=======
/** Stream: the cameras lined up with the sound, the effects this computer adds to the broadcast (Host FX), and the broadcast's own mix, whose desk is the virtual mixer's. */
export function StreamView({ onBrowse }: StreamViewProps) {
  const { open } = useOpenMixer()
>>>>>>> a6e1caee8ddd14763ac59fd2d53f2217136b4302
  return (
    <PlacesColumn testId="mixing-stream">
      <CamerasPlace />
      <HostFxPlace onBrowse={onBrowse} />
      <BroadcastPlace onOpen={() => open(VIRTUAL_MIXER)} />
    </PlacesColumn>
  )
}
