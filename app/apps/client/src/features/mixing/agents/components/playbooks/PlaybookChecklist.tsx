import { PlaybookStepItem } from './PlaybookStepItem'
import { useMarkPlaybookStep } from '../../hooks/useMarkPlaybookStep'
import type { PlaybookStatus, PlaybookStep } from '../../playbookTypes'
import { playbookStepState } from '../../utils/playbookStepState'

interface PlaybookChecklistProps {
  playbookId: string
  steps: PlaybookStep[]
  status: PlaybookStatus | undefined
  /** The person may tick steps (mixing.control). */
  canMark: boolean
  compact?: boolean
}

/** A playbook's steps as a checklist for today: ticked by Church Hub, by the agent or by hand, the run's step filled. */
export function PlaybookChecklist({
  playbookId,
  steps,
  status,
  canMark,
  compact = false,
}: PlaybookChecklistProps) {
  const mark = useMarkPlaybookStep()
  const run = status?.run
  return (
    <ol
      data-testid="mixing-playbook-checklist"
      className="-mx-2 flex flex-col gap-0.5"
    >
      {steps.map((step) => {
        const stepStatus = status?.steps.find((s) => s.number === step.number)
        const state = playbookStepState(step.number, stepStatus, run)
        return (
          <PlaybookStepItem
            key={step.number}
            step={step}
            state={state}
            status={stepStatus}
            run={state === 'current' && run ? run : undefined}
            compact={compact}
            onMark={
              canMark
                ? (next) =>
                    mark.mutate({ playbookId, step: step.number, state: next })
                : undefined
            }
          />
        )
      })}
    </ol>
  )
}
