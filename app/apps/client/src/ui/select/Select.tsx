import { type KeyboardEvent, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useIsPhone } from '~/hooks/useIsPhone'
import { fieldLabel } from './fieldLabel'
import { handleSelectKey, type KeySource } from './handleSelectKey'
import { itemId, SelectListBox } from './SelectListBox'
import { SelectSearchBox } from './SelectSearchBox'
import { SelectSurface } from './SelectSurface'
import { type SelectSize, SelectTrigger } from './SelectTrigger'
import type { SelectOption, SelectValue } from './selectTypes'
import { useSelectList } from './useSelectList'

/** Lists longer than this get a search box. */
const SEARCH_THRESHOLD = 7

export interface SelectProps<T extends SelectValue> {
  value: T | null | undefined
  onChange: (value: T) => void
  options: readonly SelectOption<T>[]
  /** Shown while no option is chosen. Defaults to "Choose…". */
  placeholder?: string
  /** The trigger's id, for a `<label htmlFor>`. */
  id?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  disabled?: boolean
  /** Show the search box. Defaults to on past seven options. */
  searchable?: boolean
  /** `lg` is a 44px trigger, for a control a page is built around. */
  size?: SelectSize
  className?: string
  /**
   * For a list that holds several choices: the ones ticked now, and the words
   * for them on the trigger. `onChange` then gets the option to tick or untick,
   * and the list stays open. `value` is unused.
   */
  several?: { values: readonly T[]; label: string }
  /** Offers an × on the trigger that empties the choice. */
  onClear?: () => void
  /** Offers "Create “…”" for a query matching no option; resolves to the new value. */
  onCreate?: (name: string) => Promise<T | null | undefined>
  createLabel?: string
  /** Offers a delete button on each option (and the Delete key on the active one). */
  onDelete?: (value: T) => void
  /** Roots the test ids: the trigger, `-dropdown` (the list), `-option` (each, with `data-value`), `-search`, `-clear`. */
  testId?: string
}

/**
 * Picks one value from a list. It looks like the app's text inputs and opens
 * a list under itself (a bottom sheet on a phone) with a search box when the
 * list is long. It follows the ARIA combobox and listbox pattern: arrows,
 * Home/End, Page Up/Down, typeahead, Enter, Tab, and Escape, which closes
 * only the list and never reaches the page's own Escape.
 */
export function Select<T extends SelectValue>({
  value,
  onChange,
  options,
  placeholder,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  disabled,
  searchable,
  size = 'md',
  className = '',
  several,
  onClear,
  onCreate,
  createLabel,
  onDelete,
  testId,
}: SelectProps<T>) {
  const { t } = useTranslation('common')
  const isPhone = useIsPhone()
  const list = useSelectList({ options, value, onChange, onCreate })
  const anchorRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const showSearch =
    searchable ?? (options.length > SEARCH_THRESHOLD || !!onCreate)
  const chosen = options.find((option) => option.value === value)
  const { index: activeIndex } = list.active
  const activeId = activeIndex >= 0 ? itemId(listId, activeIndex) : undefined
  const searchHasFocus = showSearch && !isPhone

  const close = (refocus: boolean) => {
    list.close()
    if (refocus) triggerRef.current?.focus()
  }
  useCloseOnEscape(list.isOpen, () => close(true))

  const pick = async (index: number, refocus: boolean) => {
    if (!several) {
      if (await list.commit(index)) close(refocus)
      // Tab moves on from the list; Enter, Space or a click tick a row.
    } else if (refocus) await list.commit(index)
    else close(false)
  }

  useEffect(() => {
    if (list.isOpen && searchHasFocus) searchRef.current?.focus()
  }, [list.isOpen, searchHasFocus])

  useEffect(() => {
    if (!list.isOpen || !activeId) return
    document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [list.isOpen, activeId])

  const onKeyDown = (source: KeySource) => (event: KeyboardEvent) =>
    handleSelectKey(event, {
      list,
      source,
      showSearch,
      pick: (index, refocus) => void pick(index, refocus),
      typeIntoSearch: (letter) => {
        list.changeQuery(list.query + letter)
        searchRef.current?.focus()
      },
      focusTrigger: () => triggerRef.current?.focus(),
      onDelete,
    })

  return (
    <div ref={anchorRef} className={`relative ${className}`}>
      <SelectTrigger
        ref={triggerRef}
        id={id}
        listId={listId}
        isOpen={list.isOpen}
        activeId={searchHasFocus || isPhone ? undefined : activeId}
        label={several?.label ?? chosen?.label}
        icon={chosen?.icon}
        hint={chosen?.hint}
        placeholder={placeholder ?? t('picker.placeholder')}
        disabled={disabled}
        ariaLabel={ariaLabel}
        ariaLabelledBy={ariaLabelledBy}
        size={size}
        value={several?.values.join() ?? String(value ?? '')}
        onToggle={() => (list.isOpen ? close(true) : list.open('', false))}
        onKeyDown={onKeyDown('trigger')}
        clearLabel={t('picker.clear')}
        onClear={onClear}
        testId={testId}
      />
      {list.isOpen && (
        <SelectSurface
          anchor={anchorRef}
          asSheet={isPhone}
          title={fieldLabel(triggerRef.current, ariaLabel, ariaLabelledBy)}
          onClose={() => close(isPhone)}
          onSheetKeyDown={onKeyDown('sheet')}
        >
          {showSearch && (
            <SelectSearchBox
              listId={listId}
              activeId={activeId}
              query={list.query}
              large={isPhone}
              onQueryChange={list.changeQuery}
              onKeyDown={onKeyDown('search')}
              inputRef={searchRef}
              testId={testId}
            />
          )}
          <SelectListBox
            id={listId}
            label={ariaLabel}
            labelledBy={ariaLabelledBy}
            items={list.items}
            chosen={several?.values ?? [value]}
            isMultiple={!!several}
            active={list.active}
            large={isPhone}
            createLabel={createLabel}
            deleteLabel={(option) => t('picker.delete', { name: option.label })}
            onPick={(index) => void pick(index, true)}
            onHover={list.hover}
            onDelete={onDelete}
            testId={testId}
          />
        </SelectSurface>
      )}
    </div>
  )
}
