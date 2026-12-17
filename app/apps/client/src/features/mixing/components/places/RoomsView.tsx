import { Ruler } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'

/** Rooms: each room's sound measured, rung out and remembered. */
export function RoomsView() {
  return (
    <PlacesColumn testId="mixing-rooms">
      <Place place="rooms" icon={Ruler} />
    </PlacesColumn>
  )
}
