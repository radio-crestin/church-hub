import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { MemoryAddField } from './MemoryAddField'
import { MemoryRowGroup } from './MemoryRowGroup'
import { MemoryRowItem } from './MemoryRowItem'
import { MemorySummaryItem } from './MemorySummaryItem'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useMemory } from '../../hooks/useMemory'
import { useMixingToolAction } from '../../hooks/useMixingToolAction'
import type {
  MemoryRow,
  MemoryRowAction,
  MemoryRowSection,
  MemoryScope,
} from '../../memoryTypes'

interface MemoryPanelProps {
  scope: MemoryScope
}

interface ChangeInput {
  scope: MemoryScope
  rowId: number
  action: MemoryRowAction
  text?: string
}

/** What waits for a confirm: a row deleted for good, or a summary put back to the data. */
type Pending = { row: MemoryRow } | { heading: string } | null

const SECTIONS: MemoryRowSection[] = ['pinned', 'observations', 'history']

/**
 * One memory (the agents', the console's or the room's) as people see and
 * change it: Pinned first, then Observations with the Add field, then
 * History. What a person changes here, agents don't undo.
 */
export function MemoryPanel({ scope }: MemoryPanelProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const memory = useMemory(scope)
  const change = useMixingToolAction<ChangeInput>('memory', 'memory_change_row')
  const add = useMixingToolAction<{
    scope: MemoryScope
    text: string
    topic: string
  }>('memory', 'memory_add')
  const reset = useMixingToolAction<{ scope: MemoryScope; heading: string }>(
    'memory',
    'memory_reset_section',
  )
  const [pending, setPending] = useState<Pending>(null)
  const error = change.error ?? add.error ?? reset.error

  if (memory.isError) {
    return (
      <p className="text-sm text-fg-hint" data-testid="mixing-memory-error">
        {scope === 'device'
          ? t('agents.memory.noConsole')
          : t('agents.memory.failed')}
      </p>
    )
  }
  if (!memory.data) {
    return <p className="text-sm text-fg-hint">{t('agents.memory.loading')}</p>
  }

  const rows = memory.data.rows
  const edited = memory.data.summaries.filter(
    (summary) => summary.kind === 'edited',
  )
  const rowActions = (row: MemoryRow) => ({
    onAction: (action: MemoryRowAction) =>
      change.mutate({ scope, rowId: row.id, action }),
    onEdit: (text: string) =>
      change.mutateAsync({ scope, rowId: row.id, action: 'edit', text }),
    onDelete: () => setPending({ row }),
  })

  const confirm = () => {
    if (!pending) return
    if ('row' in pending) {
      change.mutate({ scope, rowId: pending.row.id, action: 'delete' })
    } else {
      reset.mutate({ scope, heading: pending.heading })
    }
    setPending(null)
  }

  return (
    <div data-testid={`mixing-memory-${scope}`} className="flex flex-col">
      {error && (
        <p role="alert" className="pb-2 text-sm text-fg">
          {error.message}
        </p>
      )}
      {edited.map((summary) => (
        <MemorySummaryItem
          key={summary.heading}
          summary={summary}
          onReset={
            canControl ? () => setPending({ heading: summary.heading }) : null
          }
        />
      ))}
      {SECTIONS.map((section) => {
        const inSection = rows.filter((row) => row.section === section)
        return (
          <MemoryRowGroup
            key={section}
            title={t(`agents.memory.sections.${section}`)}
            count={inSection.length}
            defaultOpen={section !== 'history'}
            empty={t(`agents.memory.empty.${section}`)}
            footer={
              section === 'observations' &&
              canControl && (
                <MemoryAddField
                  key={scope}
                  scope={scope}
                  onAdd={(text, topic) =>
                    add.mutateAsync({ scope, text, topic })
                  }
                />
              )
            }
            testId={`mixing-memory-section-${section}`}
          >
            {inSection.map((row) => (
              <MemoryRowItem
                key={row.id}
                row={row}
                actions={canControl ? rowActions(row) : null}
              />
            ))}
          </MemoryRowGroup>
        )
      })}
      <ConfirmModal
        isOpen={pending !== null}
        title={
          pending && 'heading' in pending
            ? t('agents.memory.resetTitle', { heading: pending.heading })
            : t('agents.memory.deleteTitle')
        }
        message={
          pending && 'heading' in pending
            ? t('agents.memory.resetMessage')
            : t('agents.memory.deleteMessage')
        }
        confirmLabel={
          pending && 'heading' in pending
            ? t('agents.memory.reset')
            : t('agents.memory.delete')
        }
        variant={pending && 'heading' in pending ? 'default' : 'danger'}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
        testId="mixing-memory-confirm"
      >
        {pending && 'row' in pending && (
          <p className="line-clamp-3 text-sm text-fg-hint">
            {pending.row.text}
          </p>
        )}
      </ConfirmModal>
    </div>
  )
}
