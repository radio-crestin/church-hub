import { Workflow } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useMixers } from '~/features/mixing/mixers/hooks/useMixers'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { AutomationEditor } from './AutomationEditor'
import { mixerKey } from '../../constants'
import { draftOf } from '../../draft/draftOf'
import { newDraft } from '../../draft/newDraft'
import { useAutomations } from '../../hooks/useAutomations'
import { ReadFailed } from '../ReadFailed'

interface OpenEditorProps {
  /** The mixer automation to change, or a new one of any kind. */
  edit: number | 'new'
  onClose: () => void
}

/** The editor, once what it starts from is read: the saved automation, or the mixer connected now for a new one. */
export function OpenEditor({ edit, onClose }: OpenEditorProps) {
  const { t } = useTranslation('automations')
  const { hasPermission } = usePermissions()
  const { data: state, isError, refetch } = useAutomations()
  const mixers = useMixers(hasPermission('mixing.view'))

  if (isError && !state) {
    return <ReadFailed text={t('loadFailed')} onRetry={refetch} />
  }
  if (!state || mixers.isLoading) return null

  if (edit === 'new') {
    const active = mixers.data?.find((mixer) => mixer.active)
    return (
      <AutomationEditor
        start={{
          ...newDraft(),
          mixer: active ? { kind: active.kind, id: active.id } : null,
        }}
        items={state.items}
        onClose={onClose}
      />
    )
  }

  const saved = state.items.find(({ key }) => key === mixerKey(edit))
  if (saved?.what.kind !== 'mixer') {
    return (
      <EmptyState
        panel
        icon={Workflow}
        title={t('editor.gone')}
        action={<Button onClick={onClose}>{t('title')}</Button>}
      />
    )
  }
  return (
    <AutomationEditor
      key={edit}
      start={draftOf(saved.what)}
      items={state.items}
      saved={{ ...saved, id: edit }}
      onClose={onClose}
    />
  )
}
