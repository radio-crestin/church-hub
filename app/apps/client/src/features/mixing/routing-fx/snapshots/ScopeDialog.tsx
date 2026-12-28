import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { ConfirmModal } from '~/ui/modal'
import {
  FULL_SCOPE,
  SCOPE_GROUPS,
  SCOPE_SECTIONS,
  type ScopeGroup,
} from './scopeSections'
import type { ConsoleSnapshotSlot } from './types'

interface ScopeDialogProps {
  /** The slot whose scope is edited; null: closed. */
  slot: ConsoleSnapshotSlot | null
  onSave: (slot: number, scope: string) => void
  onCancel: () => void
}

const CHIP =
  'h-8 rounded-lg px-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:h-11'

const validScope = (scope: string) =>
  scope.length === SCOPE_SECTIONS.length && /^[+-]+$/.test(scope)

/**
 * What loading a snapshot recalls (X AIR Edit's recall scope): a chip per
 * strip, setting and global part, grey fill when recalled, and All per group.
 */
export function ScopeDialog({ slot, onSave, onCancel }: ScopeDialogProps) {
  const { t } = useTranslation('mixing')
  const [marks, setMarks] = useState(FULL_SCOPE)

  useEffectOnChange(() => {
    if (slot) setMarks(validScope(slot.scope) ? slot.scope : FULL_SCOPE)
  }, [slot])

  const toggle = (index: number) =>
    setMarks(
      (current) =>
        current.slice(0, index) +
        (current[index] === '+' ? '-' : '+') +
        current.slice(index + 1),
    )
  const setGroup = (group: ScopeGroup, mark: '+' | '-') =>
    setMarks((current) =>
      [...current]
        .map((old, i) => (SCOPE_SECTIONS[i]?.group === group ? mark : old))
        .join(''),
    )

  return (
    <ConfirmModal
      isOpen={slot !== null}
      title={t('routingFx.snapshots.scope.title', { name: slot?.name ?? '' })}
      message={t('routingFx.snapshots.scope.message')}
      confirmLabel={t('routingFx.snapshots.scope.save')}
      onConfirm={() => slot && onSave(slot.slot, marks)}
      onCancel={onCancel}
      testId="mixing-console-snapshot-scope-dialog"
    >
      <div className="flex max-h-[55vh] flex-col gap-4 overflow-y-auto">
        {SCOPE_GROUPS.map((group) => {
          const all = SCOPE_SECTIONS.every(
            (section, i) => section.group !== group || marks[i] === '+',
          )
          return (
            <fieldset key={group} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-sm font-medium text-fg">
                  {t(`routingFx.snapshots.scope.group.${group}`)}
                </legend>
                <button
                  type="button"
                  aria-pressed={all}
                  onClick={() => setGroup(group, all ? '-' : '+')}
                  data-testid={`mixing-snapshot-scope-all-${group}`}
                  className={`${CHIP} bg-field text-fg-label hover:bg-hover hover:text-fg`}
                >
                  {all
                    ? t('routingFx.snapshots.scope.none')
                    : t('routingFx.snapshots.scope.all')}
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {SCOPE_SECTIONS.map((section, i) => {
                  if (section.group !== group) return null
                  const on = marks[i] === '+'
                  return (
                    <button
                      key={`${section.key}-${section.number ?? 0}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(i)}
                      data-testid={`mixing-snapshot-scope-${i}`}
                      className={`${CHIP} ${
                        on
                          ? 'bg-selected text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]'
                          : 'bg-field text-fg-hint hover:bg-hover hover:text-fg-label'
                      }`}
                    >
                      {t(`routingFx.snapshots.scope.section.${section.key}`, {
                        number: section.number,
                      })}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )
        })}
      </div>
    </ConfirmModal>
  )
}
