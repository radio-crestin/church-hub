import type { ScreenshotName } from '../../screenshots'
import { Screenshot } from '../Screenshot'

/**
 * The church computer's window in close-up: the app's page, larger than the
 * room, its far edges out of the picture.
 */
export function RoomComputer({
  screen,
  alt,
}: {
  screen: ScreenshotName
  alt: string
}) {
  return (
    <div className="room-device room-computer">
      <Screenshot
        name={screen}
        alt={alt}
        sizes="(min-width: 1248px) 800px, (min-width: 1024px) 60vw, (min-width: 768px) 100vw, 150vw"
        className="room-window"
      />
    </div>
  )
}
