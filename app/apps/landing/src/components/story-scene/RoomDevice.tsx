import type { Device } from './chapters'
import { RoomComputer } from './RoomComputer'
import { RoomMonitor } from './RoomMonitor'
import { RoomPhone } from './RoomPhone'
import { RoomProjector } from './RoomProjector'
import { IPhone } from '../hero-scene/IPhone'
import { YouTubeLive } from '../hero-scene/YouTubeLive'

/** One device of a chapter's room; `alt` describes what it shows. */
export function RoomDevice({ device, alt }: { device: Device; alt: string }) {
  switch (device.kind) {
    case 'computer':
      return <RoomComputer screen={device.screen} alt={alt} />
    case 'projector':
      return <RoomProjector slide={device.slide} alt={alt} />
    case 'monitor':
      return <RoomMonitor screen={device.screen} alt={alt} />
    case 'phone':
      return (
        <RoomPhone
          screen={device.screen}
          alt={alt}
          tap={device.tap}
          time={device.time}
        />
      )
    case 'youtube':
      return (
        <IPhone
          className="room-device room-phone iphone-youtube"
          time={device.time}
        >
          <YouTubeLive />
        </IPhone>
      )
  }
}
