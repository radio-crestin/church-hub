import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { EmptyState } from '~/ui/page'
import { SubjectList, type SubjectListProps } from './SubjectList'

interface SubjectColumnsProps extends SubjectListProps {
  /** Another value starts the list again, its search cleared. */
  listKey: string
  /** Names the list. */
  label: string
  /** Names the open one's side. */
  editorLabel: string
  /** Shown with `empty` when there is nothing to list. */
  icon: LucideIcon
  /** Closes the open one, where it stands in the list's place. */
  onBack: () => void
  /** The open one's editor; nothing while none is open. */
  editor: ReactNode
}

/**
 * Settings' lists of people, bands and microphones. With none open the list
 * takes the whole width, in as many columns as fit; an open one takes the
 * room beside it, the list scrolling at its height, or its place where there
 * is no room for both. With nothing to list, that is said over the whole
 * page, and a first one's editor takes the whole width.
 */
export function SubjectColumns({
  listKey,
  label,
  editorLabel,
  icon,
  onBack,
  editor,
  ...list
}: SubjectColumnsProps) {
  const { t } = useTranslation('mixing')

  const nothing = list.rows?.length === 0

  if (nothing && !editor) {
    return (
      <EmptyState icon={icon} title={list.empty} panel testId={list.testId} />
    )
  }
  return (
    <div className="@container">
      <div className="flex gap-3">
        {!nothing && (
          <section
            aria-label={label}
            className={`min-w-0 rounded-xl border border-line bg-panel ${editor ? 'relative hidden min-h-96 w-60 shrink-0 @min-[38rem]:block @2xl:w-72' : 'flex-1'}`}
          >
            <div
              className={`p-2 ${editor ? 'scrollbar-thin absolute inset-0 overflow-y-auto' : ''}`}
            >
              <SubjectList key={listKey} {...list} />
            </div>
          </section>
        )}
        {editor && (
          <div
            className="min-w-0 flex-1"
            role="region"
            aria-label={editorLabel}
          >
            <Button
              variant="ghost"
              className="mb-2 h-11 @min-[38rem]:hidden"
              onClick={onBack}
            >
              {t('people.back')}
            </Button>
            {editor}
          </div>
        )}
      </div>
    </div>
  )
}
