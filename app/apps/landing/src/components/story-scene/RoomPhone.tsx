import type { Point } from './chapters'
import type { ScreenshotName } from '../../screenshots'
import { IPhone } from '../hero-scene/IPhone'
import { pointAt } from '../hero-scene/pointAt'
import { Screenshot } from '../Screenshot'

/** An iPhone with the app (or a page) on it, and where a finger taps. */
export function RoomPhone({
  screen,
  alt,
  tap,
  time,
}: {
  screen: ScreenshotName
  alt: string
  tap?: Point
  time: string
}) {
  return (
    <IPhone className="room-device room-phone" time={time}>
      <div className="phone-shot">
        <Screenshot
          name={screen}
          alt={alt}
          sizes="(min-width: 1248px) 300px, (min-width: 1024px) 24vw, (min-width: 768px) 40vw, 60vw"
          className="h-full w-full"
        />
        {tap && (
          <span className="room-tap" style={pointAt(tap)} aria-hidden="true" />
        )}
      </div>
    </IPhone>
  )
}
