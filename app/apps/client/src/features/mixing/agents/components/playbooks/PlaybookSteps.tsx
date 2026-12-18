import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { PlaybookRunStatus } from './PlaybookRunStatus'
import { PlaybookStepItem } from './PlaybookStepItem'
import { usePlaybookRun } from '../../hooks/usePlaybookRun'
import type { PlaybookStep } from '../../playbookTypes'
import { playbookStepState } from '../../utils/playbookStepState'

interface PlaybookStepsProps {
  playbookId: string
  steps: PlaybookStep[]
}

/** The steps, following the newest run live: done ones checked, the current one filled. */
export function PlaybookSteps({ playbookId, steps }: PlaybookStepsProps) {
  const { t } = useTranslation('mixing')
  const run = usePlaybookRun(playbookId)
  return (
    <SettingsSection
      title={t('agents.playbooks.stepsTitle')}
      description={<PlaybookRunStatus run={run} />}
      testId="mixing-playbook-steps"
    >
      <ol className="-mx-2 flex flex-col gap-1">
        {steps.map((step) => {
          const state = playbookStepState(step.number, run)
          return (
            <PlaybookStepItem
              key={step.number}
              step={step}
              state={state}
              run={state === 'current' ? run : undefined}
            />
          )
        })}
      </ol>
    </SettingsSection>
  )
}
