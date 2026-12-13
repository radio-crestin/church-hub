import { ProjectedContent } from './ProjectedContent'
import { stepProps } from './stepProps'
import { useSteps } from './useSteps'
import { usePage } from '../PageContext'

/**
 * The church's screen, hung at the window's top-right corner: what the
 * projector throws on it at each step, or the demo's own (src/client/demo.ts).
 */
export function ChurchScreen() {
  const { stage } = usePage().strings
  const steps = useSteps()
  return (
    <figure className="church-screen">
      <div className="projection-screen">
        <div className="stage" role="img" aria-label={stage.screen}>
          {steps.map((step, index) => (
            <div key={step.screen} className="slide" {...stepProps(index)}>
              <ProjectedContent slide={step.slide} />
            </div>
          ))}
        </div>
      </div>
      <figcaption className="scene-caption">{stage.screen}</figcaption>
    </figure>
  )
}
