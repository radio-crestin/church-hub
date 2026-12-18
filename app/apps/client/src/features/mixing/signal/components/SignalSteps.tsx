import type { SignalPageView } from '../types'

/** Where the person is in the walk: one short bar per mic, done ones darker; grey only. */
export function SignalSteps({ view }: { view: SignalPageView }) {
  if (view.steps.length < 2) return null
  return (
    <div aria-hidden="true" className="flex gap-1">
      {view.steps.map((step, i) => (
        <span
          key={`${i}-${step.label}`}
          className={`h-1 flex-1 rounded-full ${
            i < view.step
              ? 'bg-fg-hint'
              : i === view.step
                ? 'bg-fg'
                : 'bg-line-strong'
          }`}
        />
      ))}
    </div>
  )
}
