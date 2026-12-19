import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { MixingNotice } from '../../../components/MixingNotice'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import type { PlaybookDetail, PlaybookSummary } from '../../playbookTypes'

interface PlaybookEditorProps {
  /** The playbook to change; null for a new one, which starts from the template. */
  id: string | null
  onCancel: () => void
  onSaved: (id: string) => void
}

/**
 * A playbook's whole markdown in one field. Saving a built-in keeps the
 * user's customized copy; a refused save says why under the field.
 */
export function PlaybookEditor({ id, onCancel, onSaved }: PlaybookEditorProps) {
  const { t } = useTranslation('mixing')
  const isNew = id === null
  const playbook = useMixingTool<PlaybookDetail>(
    'playbooks',
    'get_playbook',
    { id },
    !isNew,
  )
  const template = useMixingTool<{ markdown: string }>(
    'playbooks',
    'app_new_playbook_template',
    {},
    isNew,
  )
  const create = useMixingToolAction<{ markdown: string }, PlaybookSummary>(
    'playbooks',
    'create_playbook',
  )
  const update = useMixingToolAction<
    { id: string; markdown: string },
    PlaybookSummary
  >('playbooks', 'update_playbook')
  const [draft, setDraft] = useState<string | null>(null)
  const loaded = isNew ? template.data?.markdown : playbook.data?.markdown
  const markdown = draft ?? loaded ?? ''
  const save = isNew ? create : update

  const submit = () => {
    const done = { onSuccess: (saved: PlaybookSummary) => onSaved(saved.id) }
    if (isNew) create.mutate({ markdown }, done)
    else update.mutate({ id, markdown }, done)
  }

  return (
    <SettingsSection
      title={
        isNew
          ? t('agents.playbooks.newTitle')
          : t('agents.playbooks.editTitle', {
              title: playbook.data?.title ?? id,
            })
      }
      description={
        playbook.data?.source === 'built-in'
          ? t('agents.playbooks.editBuiltinHint')
          : t('agents.playbooks.editHint')
      }
      testId="mixing-playbook-editor"
    >
      <div className="flex flex-col gap-3">
        <textarea
          value={markdown}
          onChange={(event) => setDraft(event.target.value)}
          disabled={loaded === undefined}
          spellCheck={false}
          aria-label={t('agents.playbooks.markdown')}
          data-testid="mixing-playbook-markdown"
          className="h-[60dvh] min-h-64 w-full resize-y rounded-[10px] border-0 bg-field p-3 font-mono text-base leading-relaxed text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus md:text-xs"
        />
        {save.error && (
          <MixingNotice icon={CircleAlert} testId="mixing-playbook-save-error">
            <span role="alert">{save.error.message}</span>
          </MixingNotice>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            onClick={onCancel}
            data-testid="mixing-playbook-cancel"
            className="max-md:h-11"
          >
            {t('agents.playbooks.cancel')}
          </Button>
          <Button
            onClick={submit}
            disabled={loaded === undefined || save.isPending}
            data-testid="mixing-playbook-save"
            className="max-md:h-11"
          >
            {t('agents.playbooks.save')}
          </Button>
        </div>
      </div>
    </SettingsSection>
  )
}
