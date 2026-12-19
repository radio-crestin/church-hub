import { Radio } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'
import { HostFxPlace } from '../../hostfx/components/HostFxPlace'
import { CamerasPlace } from '../../obs/components/CamerasPlace'

interface StreamViewProps {
  /** Opens the effects browser beside the view (a sheet on a phone). */
  onBrowse: () => void
}

/** Stream: the cameras lined up with the sound, the effects this computer adds to the broadcast (Host FX), and the broadcast's own mix. */
export function StreamView({ onBrowse }: StreamViewProps) {
  return (
    <PlacesColumn testId="mixing-stream">
      <CamerasPlace />
      <HostFxPlace onBrowse={onBrowse} />
      <Place place="broadcast" icon={Radio} mixer="virtual" />
    </PlacesColumn>
  )
}
