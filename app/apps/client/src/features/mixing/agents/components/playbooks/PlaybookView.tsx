import { CircleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { BackButton } from '~/ui/button'
import { PlaybookActions } from './PlaybookActions'
import { PlaybookGuide } from './PlaybookGuide'
import { PlaybookPrompt } from './PlaybookPrompt'
import { PlaybookSourceBadge } from './PlaybookSourceBadge'
import { PlaybookSteps } from './PlaybookSteps'
import { MixingNotice } from '../../../components/MixingNotice'
import { useMixingTool } from '../../hooks/useMixingTool'
import type { PlaybookDetail } from '../../playbookTypes'

interface PlaybookViewProps {
  id: string
  canControl: boolean
  onBack: () => void
  onEdit: () => void
  onOpen: (id: string) => void
}

/** One playbook open: what it needs, what can be done with it, the prompt that runs it, and its steps live. */
export function PlaybookView({
  id,
  canControl,
  onBack,
  onEdit,
  onOpen,
}: PlaybookViewProps) {
  const { t } = useTranslation('mixing')
  const detail = useMixingTool<PlaybookDetail>('playbooks', 'get_playbook', {
    id,
  })
  const playbook = detail.data
  return (
    <div className="flex flex-col gap-3" data-testid="mixing-playbook-open">
      <div>
        <BackButton
          destination={t('agents.playbooks.title')}
          onClick={onBack}
          testId="mixing-playbook-back"
          className="-ml-2"
        />
      </div>
      {detail.isError && (
        <MixingNotice icon={CircleAlert} testId="mixing-playbook-gone">
          {t('agents.playbooks.gone')}
        </MixingNotice>
      )}
      {playbook && (
        <>
          <SettingsSection
            title={playbook.title}
            description={playbook.description}
            actions={<PlaybookSourceBadge source={playbook.source} />}
            testId="mixing-playbook-about"
          >
            <div className="flex flex-col gap-4">
              <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-fg-hint">{t('agents.playbooks.time')}</dt>
                <dd className="tabular-nums text-fg-body">
                  {[
                    t('agents.playbooks.steps', { count: playbook.stepCount }),
                    playbook.estimatedTime,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </dd>
                {playbook.equipment.length > 0 && (
                  <>
                    <dt className="text-fg-hint max-sm:mt-2">
                      {t('agents.playbooks.equipment')}
                    </dt>
                    <dd className="text-fg-body">
                      <ul className="flex flex-col gap-0.5">
                        {playbook.equipment.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </dd>
                  </>
                )}
              </dl>
              {playbook.errors.length > 0 && (
                <MixingNotice
                  icon={CircleAlert}
                  testId="mixing-playbook-errors"
                >
                  {t('agents.playbooks.errors', {
                    errors: playbook.errors.join('; '),
                  })}
                </MixingNotice>
              )}
              {canControl && (
                <PlaybookActions
                  playbook={playbook}
                  onEdit={onEdit}
                  onOpen={onOpen}
                  onDeleted={onBack}
                />
              )}
              {playbook.errors.length === 0 && (
                <PlaybookGuide
                  id={playbook.id}
                  prompt={playbook.launchPrompt}
                />
              )}
              <PlaybookPrompt prompt={playbook.launchPrompt} />
            </div>
          </SettingsSection>
          <PlaybookSteps playbookId={playbook.id} steps={playbook.steps} />
        </>
      )}
    </div>
  )
}
