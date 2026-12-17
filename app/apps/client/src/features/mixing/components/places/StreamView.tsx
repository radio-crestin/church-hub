import { AudioWaveform, Radio } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'

/** Stream: the broadcast's own mix, and the effects this computer adds to it (host FX). */
export function StreamView() {
  return (
    <PlacesColumn testId="mixing-stream">
      <Place place="broadcast" icon={Radio} />
      <Place place="hostFx" icon={AudioWaveform} />
    </PlacesColumn>
  )
}
