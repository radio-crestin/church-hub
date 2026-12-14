import { useMemo, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { buildItems } from './buildItems'
import { findTypeaheadMatch } from './findTypeaheadMatch'
import { nextEnabledIndex } from './nextEnabledIndex'
import type { SelectOption, SelectValue } from './selectTypes'
import { useTypeahead } from './useTypeahead'

const logger = createLogger('select')

/** The row the keyboard or the pointer is on, and which of them put it there. */
export interface ActiveRow {
  index: number
  byKeyboard: boolean
}

interface SelectListArgs<T extends SelectValue> {
  options: readonly SelectOption<T>[]
  value: T | null | undefined
  onChange: (value: T) => void
  onCreate?: (name: string) => Promise<T | null | undefined>
}

/**
 * The state of a Select's list: open or not, the search query, the rows it
 * shows and the active one, and choosing a row.
 */
export function useSelectList<T extends SelectValue>({
  options,
  value,
  onChange,
  onCreate,
}: SelectListArgs<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState<ActiveRow>({
    index: -1,
    byKeyboard: false,
  })
  const creating = useRef(false)
  const typeahead = useTypeahead()
  const canCreate = !!onCreate
  const items = useMemo(
    () => buildItems(options, query, canCreate),
    [options, query, canCreate],
  )

  const firstRow = (rows = items) => nextEnabledIndex(rows, -1, 1)
  const lastRow = () => nextEnabledIndex(items, items.length, -1)

  /** Opens on the chosen row; with nothing chosen, on the first row for the keyboard and on none for a click or tap. */
  const open = (startQuery = '', byKeyboard = true) => {
    const rows = buildItems(options, startQuery, canCreate)
    const chosen = rows.findIndex(
      (item) => item.kind === 'option' && item.option.value === value,
    )
    const fallback = byKeyboard ? firstRow(rows) : -1
    setQuery(startQuery)
    setActive({
      index: chosen >= 0 && !startQuery ? chosen : fallback,
      byKeyboard,
    })
    setIsOpen(true)
  }

  const close = () => {
    setIsOpen(false)
    setQuery('')
  }

  const changeQuery = (next: string) => {
    setQuery(next)
    const rows = buildItems(options, next, canCreate)
    setActive({ index: firstRow(rows), byKeyboard: true })
  }

  const move = (step: number) =>
    setActive((row) => ({
      index: nextEnabledIndex(items, row.index, step),
      byKeyboard: true,
    }))

  const moveTo = (edge: 'first' | 'last') =>
    setActive({
      index: edge === 'first' ? firstRow() : lastRow(),
      byKeyboard: true,
    })

  const hover = (index: number) => setActive({ index, byKeyboard: false })

  const jumpTo = (letter: string, from = active.index) => {
    const match = findTypeaheadMatch(items, typeahead(letter), from)
    if (match >= 0) setActive({ index: match, byKeyboard: true })
  }

  /** Takes a row; resolves whether a choice was made and the list may close. */
  const commit = async (index: number): Promise<boolean> => {
    const item = items[index]
    if (!item) return false
    if (item.kind === 'option') {
      if (item.option.disabled) return false
      if (item.option.value !== value) onChange(item.option.value)
      return true
    }
    // One "Create" at a time: a second Enter while it saves makes nothing.
    if (creating.current || !onCreate) return false
    creating.current = true
    try {
      const created = await onCreate(item.name)
      if (created !== null && created !== undefined) onChange(created)
      return true
    } catch (error) {
      logger.error('Creating an option failed', { error })
      return false
    } finally {
      creating.current = false
    }
  }

  return {
    isOpen,
    query,
    active,
    items,
    open,
    close,
    changeQuery,
    move,
    moveTo,
    hover,
    jumpTo,
    commit,
  }
}

export type SelectList<T extends SelectValue> = ReturnType<
  typeof useSelectList<T>
>
