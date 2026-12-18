import { Radio } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'
import { HostFxPlace } from '../../hostfx/components/HostFxPlace'

interface StreamViewProps {
  /** Opens the effects browser beside the view (a sheet on a phone). */
  onBrowse: () => void
}

/** Stream: the broadcast's own mix, and the effects this computer adds to it (Host FX). */
export function StreamView({ onBrowse }: StreamViewProps) {
  return (
    <PlacesColumn testId="mixing-stream">
      <HostFxPlace onBrowse={onBrowse} />
      <Place place="broadcast" icon={Radio} />
    </PlacesColumn>
  )
}
