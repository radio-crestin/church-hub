import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { PlaybookChecklist } from './PlaybookChecklist'
import { PlaybookRunStatus } from './PlaybookRunStatus'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { usePlaybookStatus } from '../../hooks/usePlaybookStatus'
import type { PlaybookStep } from '../../playbookTypes'

interface PlaybookStepsProps {
  playbookId: string
  steps: PlaybookStep[]
}

/** The steps as today's checklist, following the run live: ticked ones checked, the current one filled. */
export function PlaybookSteps({ playbookId, steps }: PlaybookStepsProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const status = usePlaybookStatus(playbookId)
  return (
    <SettingsSection
      title={t('agents.playbooks.stepsTitle')}
      description={<PlaybookRunStatus run={status.data?.run ?? undefined} />}
      testId="mixing-playbook-steps"
    >
      <PlaybookChecklist
        playbookId={playbookId}
        steps={steps}
        status={status.data}
        canMark={canControl}
      />
    </SettingsSection>
  )
}
