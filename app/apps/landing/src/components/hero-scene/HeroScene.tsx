import type { CSSProperties } from 'react'

import { AppWindow } from './AppWindow'
import { ChurchScreen } from './ChurchScreen'
import { PlayerBar } from './PlayerBar'
import { TourPhones } from './TourPhones'
import { STEP_MS, TOUR_STEPS } from '../../tour'
import { usePage } from '../PageContext'

/**
 * The hero's proof, wider than the text above it and, on a wide screen, as
 * tall as the screen: the app in a large window, the church's screen hung
 * at its top-right corner, the phone at its foot when it plays a part. On a
 * wide screen it is the real app, loaded in the background
 * (src/client/demo.ts); its video tour plays the steps with a caption under
 * each (src/client/tour.ts), as it does by default on a phone.
 */
export function HeroScene() {
  const { stage } = usePage().strings
  return (
    <div className="scene-wrap mt-10 md:mt-14">
      <section
        className="scene"
        aria-label={stage.tour.label}
        data-tour
        data-mode="tour"
        data-total={TOUR_STEPS.length}
        data-playing="false"
        style={{ '--step-ms': `${STEP_MS}ms` } as CSSProperties}
      >
        <div className="scene-stage">
          <div className="stage-frame">
            <div className="stage-picture">
              <AppWindow />
              <ChurchScreen />
              <TourPhones />
            </div>
            <PlayerBar />
          </div>
        </div>
      </section>
    </div>
  )
}
