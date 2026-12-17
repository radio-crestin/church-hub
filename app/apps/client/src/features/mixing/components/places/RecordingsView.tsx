import { Disc3 } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'

/** Recordings: each service recorded track by track, played back for a soundcheck. */
export function RecordingsView() {
  return (
    <PlacesColumn testId="mixing-recordings">
      <Place place="recordings" icon={Disc3} />
    </PlacesColumn>
  )
}
