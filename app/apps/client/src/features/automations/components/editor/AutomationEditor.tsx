import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { BackButton } from '~/ui/button'
import { Page, PageHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'
import { ActCard } from './act/ActCard'
import { CheckCard } from './check/CheckCard'
import { DeleteAutomation } from './DeleteAutomation'
import { EndCard } from './EndCard'
import { SaveButtons } from './SaveButtons'
import { WhenCard } from './when/WhenCard'
import { actsFor } from '../../draft/actsFor'
import { draftWhat } from '../../draft/draftWhat'
import { fitted } from '../../draft/fitted'
import type { Act, Draft, When } from '../../draft/types'
import { useMayMake } from '../../hooks/useMayMake'
import { useSaveDraft } from '../../hooks/useSaveDraft'
import type { AutomationItem } from '../../types'

const WHENS: When[] = [
  'scene',
  'song',
  'always',
  'content',
  'stream',
  'time',
  'start',
]
/** What a mixer automation can wait for: one stays a mixer's when changed. */
const MIXER_WHENS: When[] = ['scene', 'song', 'always']

interface AutomationEditorProps {
  start: Draft
  items: AutomationItem[]
  /** The mixer automation being changed; undefined for a new one. */
  saved?: AutomationItem & { id: number }
  onClose: () => void
}

/** Makes an automation, or changes a mixer's: when, what, how it ends, and what comes of it in plain words. */
export function AutomationEditor({
  start,
  items,
  saved,
  onClose,
}: AutomationEditorProps) {
  const { t } = useTranslation('automations')
  const { showToast } = useToast()
  const isPhone = useIsPhone()
  const may = useMayMake()
  const save = useSaveDraft()
  const [draft, setDraft] = useState(start)

  const mayDo = (act: Act) =>
    saved
      ? act === 'mixer'
      : act === 'mixer'
        ? may.mixer
        : act === 'scene'
          ? may.scene
          : may.presentation
  const change = (part: Partial<Draft>) =>
    setDraft((now) => fitted({ ...now, ...part }, mayDo))

  const whens = (saved ? MIXER_WHENS : WHENS).filter((when) =>
    // Which event is asked after: here the one that can do the most stands for them.
    actsFor({ ...draft, when, event: 'stream_started' }).some(mayDo),
  )
  const canSave = saved ? saved.canChange : may.any
  const buttons = canSave && (
    <SaveButtons
      wasOn={saved?.enabled ?? null}
      ready={draftWhat(draft) !== null && !save.isPending}
      onSave={(enabled) =>
        save.mutate(
          { id: saved?.id ?? null, draft, enabled },
          {
            onSuccess: () => {
              showToast(t('editor.saved'), 'success')
              onClose()
            },
          },
        )
      }
    />
  )
  const hasEnd =
    draft.act === 'mixer' && (draft.when === 'scene' || draft.when === 'song')

  return (
    <Page testId="automation-editor">
      <PageHeader
        back={<BackButton destination={t('title')} onClick={onClose} />}
        title={t(saved ? 'editor.title' : 'editor.newTitle')}
        actions={
          <>
            {saved?.canChange && (
              <DeleteAutomation id={saved.id} onDeleted={onClose} />
            )}
            {!isPhone && buttons}
          </>
        }
      />
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,27rem)]">
        <fieldset
          disabled={!canSave}
          className="m-0 flex min-h-0 min-w-0 flex-col gap-4 border-0 p-0 lg:overflow-y-auto lg:pr-1 lg:scrollbar-thin"
        >
          {!canSave && (
            <p className="text-sm text-fg-hint">{t('editor.viewOnly')}</p>
          )}
          <WhenCard draft={draft} whens={whens} onChange={change} />
          <ActCard
            draft={draft}
            acts={actsFor(draft).filter(mayDo)}
            onChange={change}
          />
          {hasEnd && <EndCard draft={draft} onChange={change} />}
        </fieldset>
        <div className="min-h-0 lg:overflow-y-auto lg:scrollbar-thin">
          <CheckCard
            draft={draft}
            items={items}
            saved={saved}
            canTry={may.mixer}
          />
        </div>
      </div>
      {isPhone && buttons && (
        <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-app px-4 py-3">
          {buttons}
        </div>
      )}
    </Page>
  )
}
