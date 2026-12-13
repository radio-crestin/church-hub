import type { ScreenshotName } from '../../screenshots'
import { Screenshot } from '../Screenshot'

/** A stage monitor on its stand, turned to the musicians. */
export function RoomMonitor({
  screen,
  alt,
}: {
  screen: ScreenshotName
  alt: string
}) {
  return (
    <div className="room-device room-monitor">
      <div className="room-monitor-panel">
        <Screenshot
          name={screen}
          alt={alt}
          sizes="(min-width: 1248px) 580px, (min-width: 1024px) 46vw, (min-width: 768px) 74vw, 84vw"
          className="block h-auto w-full"
        />
      </div>
      <span className="room-monitor-stand" aria-hidden="true" />
    </div>
  )
}
