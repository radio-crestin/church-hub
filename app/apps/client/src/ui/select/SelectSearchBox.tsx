import { Search } from 'lucide-react'
import type { KeyboardEvent, RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import { ClearSearchButton } from '../search'

interface SelectSearchBoxProps {
  listId: string
  activeId?: string
  query: string
  large: boolean
  onQueryChange: (query: string) => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  inputRef: RefObject<HTMLInputElement | null>
  testId?: string
}

/**
 * The filter at the top of a long list. While it has focus it drives the
 * list (arrows, Enter), so it is the combobox the list belongs to.
 */
export function SelectSearchBox({
  listId,
  activeId,
  query,
  large,
  onQueryChange,
  onKeyDown,
  inputRef,
  testId,
}: SelectSearchBoxProps) {
  const { t } = useTranslation('common')
  const height = large
    ? 'h-11 text-base'
    : 'h-8 touch:h-11 text-base md:text-sm'
  return (
    <div className="shrink-0 border-b border-line p-1.5">
      <div className="relative">
        <Search
          strokeWidth={1.5}
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-label={t('picker.search')}
          autoComplete="off"
          spellCheck={false}
          value={query}
          data-testid={testId ? `${testId}-search` : undefined}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('picker.search')}
          className={`w-full rounded-lg bg-field pl-8 text-fg outline-none placeholder:text-fg-hint focus:ring-1 focus:ring-inset focus:ring-focus ${height} ${
            query ? 'pr-8' : 'pr-2.5'
          }`}
        />
        {query && (
          <ClearSearchButton
            inputRef={inputRef}
            onClear={() => onQueryChange('')}
            size={14}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-hint hover:text-fg"
          />
        )}
      </div>
    </div>
  )
}
