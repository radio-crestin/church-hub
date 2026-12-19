import { PlaybookStepItem } from './PlaybookStepItem'
import { WaitingQuestion } from '../../../terminals/components/WaitingQuestion'
import { useMarkPlaybookStep } from '../../hooks/useMarkPlaybookStep'
import { useRunQuestion } from '../../hooks/useRunQuestion'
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

/**
 * A playbook's steps as a checklist for today: ticked by Church Hub, by the
 * agent or by hand, the run's step filled; above them, the question its agent
 * waits on, answered right here (even when Church Hub already sees that step done).
 */
export function PlaybookChecklist({
  playbookId,
  steps,
  status,
  canMark,
  compact = false,
}: PlaybookChecklistProps) {
  const mark = useMarkPlaybookStep()
  const run = status?.run
  const asked = useRunQuestion(run)
  return (
    <>
      {asked && (
        <WaitingQuestion terminal={asked.terminal} canInput={asked.canInput} />
      )}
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
              askedAbove={asked !== null}
              onMark={
                canMark
                  ? (next) =>
                      mark.mutate({
                        playbookId,
                        step: step.number,
                        state: next,
                      })
                  : undefined
              }
            />
          )
        })}
      </ol>
    </>
  )
}
