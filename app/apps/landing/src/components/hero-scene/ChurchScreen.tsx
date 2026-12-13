import { ExternalLink } from 'lucide-react'

import { ProjectedContent } from './ProjectedContent'
import { stepProps } from './stepProps'
import { useSteps } from './useSteps'
import { DEMO_URL } from '../../site'
import { usePage } from '../PageContext'

/**
 * The church's screen, hung at the window's top-right corner: what the
 * projector throws on it at each step, or the demo's own (src/client/demo.ts),
 * which then opens in a tab of its own, in step with the app.
 */
export function ChurchScreen() {
  const { locale, strings } = usePage()
  const { stage } = strings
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
        {/* Shown once the demo is ready, its session in the address (demo.ts). */}
        <a
          href={`${DEMO_URL}/screen?lang=${locale}`}
          target="_blank"
          rel="noopener"
          className="screen-open focus-ring"
          hidden
          data-demo-open-screen
        >
          <span className="screen-open-hint">
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
            {stage.demo.openScreen}
          </span>
        </a>
      </div>
      <figcaption className="scene-caption">{stage.screen}</figcaption>
    </figure>
  )
}
