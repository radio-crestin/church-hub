import { Ruler } from 'lucide-react'

import { Place } from './Place'
import { PlacesColumn } from './PlacesColumn'
import { PhoneLineCheckCard } from '../../signal/components/PhoneLineCheckCard'

/** Rooms: each room's sound measured, rung out and remembered; the phone line check works today. */
export function RoomsView() {
  return (
    <PlacesColumn testId="mixing-rooms">
      <PhoneLineCheckCard />
      <Place place="rooms" icon={Ruler} />
    </PlacesColumn>
  )
}
