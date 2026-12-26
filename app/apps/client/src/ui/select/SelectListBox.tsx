import { useTranslation } from 'react-i18next'

import { groupOptions } from './groupOptions'
import { SelectCreateRow } from './SelectCreateRow'
import { SelectOptionRow } from './SelectOptionRow'
import type { SelectItem, SelectOption, SelectValue } from './selectTypes'
import type { ActiveRow } from './useSelectList'

interface SelectListBoxProps<T extends SelectValue> {
  id: string
  label?: string
  labelledBy?: string
  items: readonly SelectItem<T>[]
  /** The values shown ticked: one, or several in a list that takes several. */
  chosen: readonly (T | null | undefined)[]
  isMultiple: boolean
  active: ActiveRow
  large: boolean
  createLabel?: string
  deleteLabel: (option: SelectOption<T>) => string
  onPick: (index: number) => void
  onHover: (index: number) => void
  onDelete?: (value: T) => void
  testId?: string
}

/** The id of a row, so the focused field can point at it (aria-activedescendant). */
export function itemId(listId: string, index: number) {
  return `${listId}-item-${index}`
}

/**
 * The rows of an open Select: the options under their group names, then
 * "Create “…”" when offered, or "No matches found." when nothing matches.
 */
export function SelectListBox<T extends SelectValue>({
  id,
  label,
  labelledBy,
  items,
  chosen,
  isMultiple,
  active,
  large,
  createLabel,
  deleteLabel,
  onPick,
  onHover,
  onDelete,
  testId,
}: SelectListBoxProps<T>) {
  const { t } = useTranslation('common')
  const options = items.flatMap((item) =>
    item.kind === 'option' ? [item.option] : [],
  )
  const last = items[items.length - 1]
  const create = last?.kind === 'create' ? last : null
  let index = -1

  return (
    <div
      id={id}
      role="listbox"
      aria-multiselectable={isMultiple || undefined}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      data-testid={testId ? `${testId}-dropdown` : undefined}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 scrollbar-thin"
    >
      {items.length === 0 && (
        <div
          className={`flex items-center px-2.5 text-fg-hint ${
            large ? 'min-h-11 text-base' : 'min-h-8 text-sm'
          }`}
        >
          {t('picker.none')}
        </div>
      )}
      {groupOptions(options).map((group) => (
        <div
          key={group.name ?? ''}
          role={group.name ? 'group' : undefined}
          aria-label={group.name}
        >
          {group.name && (
            <div
              aria-hidden="true"
              className="px-2.5 pt-2 pb-1 text-xs font-medium text-fg-hint"
            >
              {group.name}
            </div>
          )}
          {group.options.map((option) => {
            index += 1
            const rowIndex = index
            return (
              <SelectOptionRow
                key={String(option.value)}
                id={itemId(id, rowIndex)}
                option={option}
                isChosen={chosen.includes(option.value)}
                isActive={rowIndex === active.index}
                byKeyboard={active.byKeyboard}
                large={large}
                onPick={() => onPick(rowIndex)}
                onHover={() => onHover(rowIndex)}
                deleteLabel={onDelete ? deleteLabel(option) : undefined}
                onDelete={onDelete ? () => onDelete(option.value) : undefined}
                testId={testId ? `${testId}-option` : undefined}
              />
            )
          })}
        </div>
      ))}
      {create && (
        <SelectCreateRow
          id={itemId(id, options.length)}
          label={t('picker.createOption', {
            action: createLabel ?? t('picker.create'),
            name: create.name,
          })}
          isActive={active.index === options.length}
          byKeyboard={active.byKeyboard}
          large={large}
          onPick={() => onPick(options.length)}
          onHover={() => onHover(options.length)}
        />
      )}
    </div>
  )
}
