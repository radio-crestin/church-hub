import { Loader2, Search, X } from 'lucide-react'
import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { ClearSearchButton } from '~/ui/search'
import { isTouchScreen } from '~/utils/isTouchScreen'
import { AddItemKeys } from './AddItemKeys'
import { AddItemPreview } from './AddItemPreview'
import { AddItemRow, rowIdOf } from './AddItemRow'
import type { AddItemGroup, AddItemMatch, AddItemResult } from '../types'

const LIST_ID = 'add-item-results'

interface AddItemSearchProps {
  /** On screen now, not behind the library or a match's own page. */
  isShown: boolean
  query: string
  onQueryChange: (query: string) => void
  onKeyDown: (event: KeyboardEvent) => void
  groups: AddItemGroup[]
  /** What the results are for: what is typed, or was a moment ago. */
  foundFor: string
  isSettled: boolean
  picked: AddItemResult | undefined
  /** Enter takes it; not while other results are on their way. */
  isPickCurrent: boolean
  onPick: (key: string) => void
  /** A kind was clicked, or a match twice, or its Add. */
  onChoose: (result: AddItemResult) => void
  /** A match was tapped where there is no room for it beside the list. */
  onOpenMatch: (match: AddItemMatch) => void
  /** Enter was pressed and waits for the results. */
  isWaiting: boolean
  placement?: ReactNode
  onClose: () => void
}

/**
 * The add window's search: what is typed finds songs, passages, web pages,
 * videos and presentations, the first one chosen, with the chosen one to look
 * at beside the list. The keyboard never leaves the field: arrows choose,
 * Enter adds.
 */
export function AddItemSearch({
  isShown,
  query,
  onQueryChange,
  onKeyDown,
  groups,
  foundFor,
  isSettled,
  picked,
  isPickCurrent,
  onPick,
  onChoose,
  onOpenMatch,
  isWaiting,
  placement,
  onClose,
}: AddItemSearchProps) {
  const { t } = useTranslation('common')
  const isPhone = useIsPhone()
  const inputRef = useRef<HTMLInputElement>(null)
  const pickedId = picked && rowIdOf(picked)
  const [isPointing, setIsPointing] = useState(false)
  // Nobody presses Enter on a touch screen before typing something.
  const showsPicked = isPickCurrent && (!!foundFor || !isTouchScreen())
  const foundNothing = groups.length === 0
  const hasPreview = !!foundFor && !isPhone && !foundNothing

  useEffect(() => {
    if (isShown && !isTouchScreen()) inputRef.current?.focus()
  }, [isShown])

  useEffect(() => {
    if (pickedId && isShown)
      document.getElementById(pickedId)?.scrollIntoView({ block: 'nearest' })
  }, [pickedId, isShown])

  return (
    <div
      className={`min-h-0 flex-1 flex-col ${isShown ? 'flex' : 'hidden'}`}
      data-testid="add-item-search-step"
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4">
        <Search
          size={18}
          strokeWidth={1.5}
          className="shrink-0 text-fg-label"
        />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="done"
          role="combobox"
          aria-expanded
          aria-controls={LIST_ID}
          aria-activedescendant={showsPicked ? pickedId : undefined}
          aria-label={t('addMenu.search')}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            setIsPointing(false)
            onKeyDown(event)
          }}
          placeholder={t('addMenu.search')}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          data-testid="add-item-search"
          className="h-13 min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-hint"
        />
        {!isSettled && (
          <Loader2
            size={16}
            strokeWidth={1.5}
            className="shrink-0 animate-spin text-fg-hint"
          />
        )}
        {query && (
          <ClearSearchButton
            inputRef={inputRef}
            onClear={() => onQueryChange('')}
            className="shrink-0 rounded p-1 text-fg-hint hover:text-fg"
          />
        )}
        <button
          aria-label={t('buttons.close')}
          type="button"
          onClick={onClose}
          className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label hover:bg-hover touch:h-11 touch:w-11"
        >
          <X size={18} strokeWidth={1.5} />
        </button>
      </div>
      {placement}
      <div className="flex min-h-0 flex-1">
        <div
          id={LIST_ID}
          role="listbox"
          aria-label={t('addMenu.title')}
          onMouseMove={({ movementX, movementY }) =>
            setIsPointing((was) => was || movementX !== 0 || movementY !== 0)
          }
          className={`min-h-0 overflow-y-auto scrollbar-thin p-2 ${hasPreview ? 'w-88 shrink-0' : 'w-full'}`}
        >
          {groups.map(({ id, label, results }) => (
            <Fragment key={id}>
              {label && (
                <p className="px-3 pt-3 pb-1 text-xs text-fg-hint first:pt-1">
                  {label}
                </p>
              )}
              {results.map((result) => (
                <AddItemRow
                  key={result.key}
                  result={result}
                  isWide={!foundFor}
                  isPointedAt={isPointing}
                  isPicked={showsPicked && result.key === picked?.key}
                  onClick={() => {
                    if ('opens' in result) return onChoose(result)
                    onPick(result.key)
                    if (isPhone) onOpenMatch(result)
                  }}
                  onDoubleClick={() => {
                    if (!('opens' in result)) onChoose(result)
                  }}
                />
              ))}
            </Fragment>
          ))}
          {foundNothing && (
            <div
              className="space-y-1 px-3 py-8 text-center"
              data-testid="add-item-nothing"
            >
              <p className="text-sm text-fg [overflow-wrap:anywhere]">
                {t('addMenu.nothingFound', { query: foundFor })}
              </p>
              <p className="text-sm text-fg-hint">{t('addMenu.searchHint')}</p>
            </div>
          )}
        </div>
        {hasPreview && (
          <div
            className={`flex min-w-0 flex-1 flex-col border-l border-line transition-opacity ${isPickCurrent ? '' : 'opacity-50'}`}
          >
            {picked && 'adds' in picked && (
              <AddItemPreview
                match={picked}
                isWaiting={isWaiting}
                onAdd={() => onChoose(picked)}
              />
            )}
            {picked && 'opens' in picked && (
              <p className="m-auto max-w-xs p-6 text-center text-sm text-fg-hint">
                {picked.detail}
              </p>
            )}
          </div>
        )}
      </div>
      <AddItemKeys opens={!!picked && 'opens' in picked} />
    </div>
  )
}
