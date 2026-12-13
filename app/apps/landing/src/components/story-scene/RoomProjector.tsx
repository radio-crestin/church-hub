import type { ProjectedSlide } from '../../tour'
import { ProjectedContent } from '../hero-scene/ProjectedContent'

/**
 * The church's screen, as the hero hangs it: its case, its matte, and the
 * slide the projector throws on it.
 */
export function RoomProjector({
  slide,
  alt,
}: {
  slide: ProjectedSlide
  alt: string
}) {
  return (
    <div className="room-device room-projector">
      <div className="projection-screen">
        <div className="stage" role="img" aria-label={alt}>
          <div className="slide" data-active="">
            <ProjectedContent slide={slide} />
          </div>
        </div>
      </div>
    </div>
  )
}
