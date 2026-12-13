import { MousePointer2 } from 'lucide-react'

import { pointAt } from './pointAt'
import { stepProps } from './stepProps'
import { TryOverlay } from './TryOverlay'
import { useSteps } from './useSteps'
import { POINTER_REST } from '../../tour'
import { usePage } from '../PageContext'
import { Screenshot } from '../Screenshot'

/**
 * The church computer's window, as large as the stage allows: the app at
 * each step of the tour and the operator's pointer, or the real app over
 * them (src/client/demo.ts), the step it opens on showing while it loads.
 */
export function AppWindow() {
  const { stage } = usePage().strings
  const { demo } = stage
  const steps = useSteps()
  return (
    <figure className="app-window">
      <div className="app-screen" data-tour-surface>
        {steps.map((step, index) => (
          <div
            key={step.screen}
            className="app-state"
            {...stepProps(index)}
            data-pointer-x={step.cursor?.x}
            data-pointer-y={step.cursor?.y}
          >
            <Screenshot
              name={step.screen}
              alt={step.alt}
              eager={index === 0}
              sizes="(min-width: 1472px) 1142px, (min-width: 1024px) 76vw, calc(100vw - 64px)"
              className="h-full w-full"
            />
          </div>
        ))}
        {/* The operator's pointer, moved by src/client/pointer.ts. */}
        <span
          className="tour-cursor tour-pointer"
          style={pointAt(POINTER_REST)}
          aria-hidden="true"
          data-tour-pointer
        >
          <MousePointer2 size={22} strokeWidth={1.5} />
          <span className="tour-click" />
        </span>
        <TryOverlay />
        <p className="app-loading" aria-hidden="true">
          <span className="demo-spinner" />
          {demo.preparing}
        </p>
      </div>
      <figcaption className="sr-only">{stage.computer}</figcaption>
    </figure>
  )
}
