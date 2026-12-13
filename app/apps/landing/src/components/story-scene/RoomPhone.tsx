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
}: {
  screen: ScreenshotName
  alt: string
  tap?: Point
}) {
  return (
    <IPhone className="room-device room-phone">
      <div className="phone-shot">
        <Screenshot
          name={screen}
          alt={alt}
          sizes="(min-width: 1248px) 180px, (min-width: 768px) 15vw, 36vw"
          className="h-full w-full"
        />
        {tap && (
          <span className="room-tap" style={pointAt(tap)} aria-hidden="true" />
        )}
      </div>
    </IPhone>
  )
}
