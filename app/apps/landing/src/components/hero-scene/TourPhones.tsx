import { IPhone } from './IPhone'
import { pointAt } from './pointAt'
import { stepProps } from './stepProps'
import { useSteps } from './useSteps'
import { YouTubeLive } from './YouTubeLive'
import { PHONE_CURSOR } from '../../tour'
import { usePage } from '../PageContext'
import { Screenshot } from '../Screenshot'

/** The operator's phone as a remote: the app's song view, Next tapped. */
function RemoteApp() {
  const { stage } = usePage().strings
  return (
    <div className="phone-shot">
      <Screenshot
        name="phone-songs"
        alt={stage.tour.phoneAlt}
        sizes="(min-width: 1024px) 240px, 28vw"
        className="h-full w-full"
      />
      <span
        className="tour-cursor tour-cursor-tap"
        style={pointAt(PHONE_CURSOR)}
        aria-hidden="true"
      >
        <span className="tour-click" />
      </span>
    </div>
  )
}

/**
 * The phone, at the steps it plays a part in: the operator's remote, then
 * the service streamed live on YouTube, as people watch it.
 */
export function TourPhones() {
  const steps = useSteps()
  return steps.map(
    (step, index) =>
      step.phone && (
        <IPhone
          key={step.screen}
          className={`tour-phone iphone-${step.phone}`}
          {...stepProps(index)}
        >
          {step.phone === 'remote' ? <RemoteApp /> : <YouTubeLive />}
        </IPhone>
      ),
  )
}
