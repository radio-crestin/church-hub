import { AudioWaveform, Radio } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'
import { CamerasPlace } from '../../obs/components/CamerasPlace'

/** Stream: the cameras lined up with the sound, the broadcast's own mix, and the effects this computer adds to it (host FX). */
export function StreamView() {
  return (
    <PlacesColumn testId="mixing-stream">
      <CamerasPlace />
      <Place place="broadcast" icon={Radio} mixer="virtual" />
      <Place place="hostFx" icon={AudioWaveform} mixer="virtual" />
    </PlacesColumn>
  )
}
