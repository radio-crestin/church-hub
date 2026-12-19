import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { PlaybookRow } from './PlaybookRow'
import { useMixingTool } from '../../hooks/useMixingTool'
import type { PlaybookSummary } from '../../playbookTypes'

interface PlaybookListProps {
  canControl: boolean
  onOpen: (id: string) => void
  onNew: () => void
}

/** Every playbook, built-in, customized and the user's own, by title. */
export function PlaybookList({ canControl, onOpen, onNew }: PlaybookListProps) {
  const { t } = useTranslation('mixing')
  const playbooks = useMixingTool<PlaybookSummary[]>(
    'playbooks',
    'list_playbooks',
  )
  return (
    // Setup's header names the place and what playbooks are; the card lists them.
    <SettingsSection
      testId="mixing-playbooks"
      actions={
        canControl && (
          <Button
            size="sm"
            onClick={onNew}
            data-testid="mixing-playbook-new"
            className="max-md:h-11"
          >
            <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('agents.playbooks.new')}
          </Button>
        )
      }
    >
      {playbooks.isError && (
        <p className="text-sm text-fg-hint">{t('agents.playbooks.failed')}</p>
      )}
      <ul className="-mx-2 flex flex-col">
        {playbooks.data?.map((playbook) => (
          <PlaybookRow key={playbook.id} playbook={playbook} onOpen={onOpen} />
        ))}
      </ul>
    </SettingsSection>
  )
}
