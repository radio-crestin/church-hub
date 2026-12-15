import type { KeyboardEvent } from 'react'

import type { SelectValue } from './selectTypes'
import type { SelectList } from './useSelectList'

const PAGE_STEP = 10

/** Where the key was pressed: the trigger, the search box, or the phone's sheet. */
export type KeySource = 'trigger' | 'search' | 'sheet'

interface KeyContext<T extends SelectValue> {
  list: SelectList<T>
  source: KeySource
  showSearch: boolean
  /** Takes the row and closes, putting focus back on the trigger (or not, for Tab). */
  pick: (index: number, refocus: boolean) => void
  /** Types a letter into the search box from elsewhere. */
  typeIntoSearch: (letter: string) => void
  /** Moves focus to the trigger, so Tab carries on from it. */
  focusTrigger: () => void
  onDelete?: (value: T) => void
}

function isPrintable(event: KeyboardEvent) {
  return (
    event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
  )
}

/** Keys while the list is open. Returns whether it took the key. */
function handleOpenKey<T extends SelectValue>(
  event: KeyboardEvent,
  {
    list,
    source,
    showSearch,
    pick,
    typeIntoSearch,
    focusTrigger,
    onDelete,
  }: KeyContext<T>,
): boolean {
  const inSearch = source === 'search'
  const { index, byKeyboard } = list.active
  switch (event.key) {
    case 'ArrowDown':
      list.move(1)
      return true
    case 'ArrowUp':
      list.move(-1)
      return true
    case 'PageDown':
      list.move(PAGE_STEP)
      return true
    case 'PageUp':
      list.move(-PAGE_STEP)
      return true
    case 'Home':
    case 'End':
      // In the search box they move the caret.
      if (inSearch) return false
      list.moveTo(event.key === 'Home' ? 'first' : 'last')
      return true
    case 'Enter':
      pick(index, true)
      return true
    case ' ':
      if (inSearch) return false
      pick(index, true)
      return true
    case 'Delete': {
      const item = list.items[index]
      if (!onDelete || item?.kind !== 'option' || (inSearch && list.query))
        return false
      onDelete(item.option.value)
      return true
    }
    case 'Tab':
      // Takes the row the keyboard moved to (never one the pointer merely
      // rests on), then lets Tab move on from the trigger.
      if (byKeyboard && list.items[index]?.kind === 'option') pick(index, false)
      else list.close()
      if (source !== 'trigger') focusTrigger()
      return false
    default:
      if (inSearch || !isPrintable(event)) return false
      if (showSearch) typeIntoSearch(event.key)
      else list.jumpTo(event.key)
      return true
  }
}

/** Keys on the closed trigger. Returns whether it took the key. */
function handleClosedKey<T extends SelectValue>(
  event: KeyboardEvent,
  { list, showSearch }: KeyContext<T>,
): boolean {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
    list.open()
    return true
  }
  if (event.key === 'Home' || event.key === 'End') {
    list.open()
    list.moveTo(event.key === 'Home' ? 'first' : 'last')
    return true
  }
  if (!isPrintable(event)) return false
  if (showSearch) list.open(event.key)
  else {
    list.open()
    list.jumpTo(event.key, -1)
  }
  return true
}

/** Keys a focused trigger keeps from the page, as a native select does: the slide keys never move the projector from here. */
const TRIGGER_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  'Enter',
  ' ',
])

/**
 * A key pressed on a Select, following the ARIA combobox pattern. Keys it
 * takes, and while the list is open every key but Tab, stop here and never
 * reach the page's shortcuts.
 */
export function handleSelectKey<T extends SelectValue>(
  event: KeyboardEvent,
  context: KeyContext<T>,
) {
  const handled = context.list.isOpen
    ? handleOpenKey(event, context)
    : handleClosedKey(event, context)
  if (handled) event.preventDefault()
  const keepFromPage =
    handled ||
    (context.list.isOpen && event.key !== 'Tab') ||
    (context.source === 'trigger' && TRIGGER_KEYS.has(event.key))
  if (keepFromPage) event.stopPropagation()
}
