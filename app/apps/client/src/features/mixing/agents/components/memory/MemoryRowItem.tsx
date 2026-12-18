import { Archive, Pencil, Pin, PinOff, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import type { MemoryRow, MemoryRowAction } from '../../memoryTypes'
import { memoryAuthorText } from '../../utils/memoryAuthorText'
import { InlineTextForm } from '../InlineTextForm'

interface MemoryRowItemProps {
  row: MemoryRow
  /** What a person may do with it (with control); null shows it read-only. */
  actions: {
    onAction: (action: MemoryRowAction) => void
    /** Resolves once the new text is saved. */
    onEdit: (text: string) => Promise<unknown>
    /** Asks first: a deleted row is gone for good. */
    onDelete: () => void
  } | null
}

/** One memory row: its text, when, what about and who wrote it, and what a person can do with it. */
export function MemoryRowItem({ row, actions }: MemoryRowItemProps) {
  const { t } = useTranslation('mixing')
  const [isEditing, setIsEditing] = useState(false)
  const testId = `mixing-memory-row-${row.id}`

  if (isEditing && actions) {
    return (
      <li data-testid={testId} className="py-2">
        <InlineTextForm
          label={t('agents.memory.rowText')}
          initial={row.text}
          submitLabel={t('agents.memory.save')}
          onSubmit={async (text) => {
            await actions.onEdit(text)
            setIsEditing(false)
          }}
          onCancel={() => setIsEditing(false)}
          autoFocus
          testId={`${testId}-editor`}
        />
      </li>
    )
  }

  return (
    <li
      data-testid={testId}
      data-section={row.section}
      className="flex flex-wrap items-start gap-x-2 py-2"
    >
      {row.section === 'pinned' && (
        <Pin
          role="img"
          aria-label={t('agents.memory.pinnedMark')}
          strokeWidth={1.75}
          className="mt-[3px] h-3.5 w-3.5 shrink-0 text-fg-label"
        />
      )}
      <div className="min-w-0 flex-1 basis-56">
        <p className="break-words text-sm text-fg">{row.text}</p>
        <p
          className="mt-0.5 text-xs text-fg-hint"
          data-testid={`${testId}-meta`}
        >
          <span className="tabular-nums">{row.date}</span>
          {` · ${row.topic} · ${memoryAuthorText(row, t)}`}
        </p>
      </div>
      {actions && (
        <div className="-my-1 ml-auto flex shrink-0">
          <HeaderIconButton
            label={t('agents.memory.edit')}
            onClick={() => setIsEditing(true)}
            data-testid={`${testId}-edit`}
          >
            <Pencil aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
          {row.section === 'history' ? (
            <HeaderIconButton
              label={t('agents.memory.restore')}
              onClick={() => actions.onAction('restore')}
              data-testid={`${testId}-restore`}
            >
              <RotateCcw
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4"
              />
            </HeaderIconButton>
          ) : (
            <>
              <HeaderIconButton
                label={
                  row.section === 'pinned'
                    ? t('agents.memory.unpin')
                    : t('agents.memory.pin')
                }
                onClick={() =>
                  actions.onAction(row.section === 'pinned' ? 'unpin' : 'pin')
                }
                data-testid={`${testId}-pin`}
              >
                {row.section === 'pinned' ? (
                  <PinOff
                    aria-hidden="true"
                    strokeWidth={1.5}
                    className="h-4 w-4"
                  />
                ) : (
                  <Pin
                    aria-hidden="true"
                    strokeWidth={1.5}
                    className="h-4 w-4"
                  />
                )}
              </HeaderIconButton>
              <HeaderIconButton
                label={t('agents.memory.toHistory')}
                onClick={() => actions.onAction('history')}
                data-testid={`${testId}-history`}
              >
                <Archive
                  aria-hidden="true"
                  strokeWidth={1.5}
                  className="h-4 w-4"
                />
              </HeaderIconButton>
            </>
          )}
          <HeaderIconButton
            label={t('agents.memory.delete')}
            onClick={actions.onDelete}
            data-testid={`${testId}-delete`}
          >
            <Trash2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </HeaderIconButton>
        </div>
      )}
    </li>
  )
}
