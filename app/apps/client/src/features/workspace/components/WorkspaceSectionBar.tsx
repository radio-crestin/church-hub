import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { Fragment, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { HeaderIconButton } from '~/ui/button'
import { useHideAllSections } from '../hooks/useHideAllSections'
import { useRevealSection } from '../hooks/useRevealSection'
import type { WorkspacePanel } from '../types'

interface WorkspaceSectionBarProps {
  workspaceId: string
  /** The page's sections, in groups parted by a hairline (`sectionsInBarOrder`). */
  groups: WorkspacePanel[][]
}

const ICON = { size: 18, strokeWidth: 1.4 } as const
const BUTTON = 'relative min-h-9 min-w-9 touch:min-h-11 touch:min-w-11'

/**
 * The slim bar at a page's right edge: a button for each section, filled in
 * grey while it is shown. A click shows it, another hides it; the last button
 * hides them all and brings the same ones back.
 */
export function WorkspaceSectionBar({
  workspaceId,
  groups,
}: WorkspaceSectionBarProps) {
  const { t } = useTranslation('common')
  const allSections = groups.flat()
  const { isAnyShown, toggleAll } = useHideAllSections(workspaceId, allSections)
  const barRef = useRef<HTMLDivElement>(null)
  const reveal = useRevealSection(barRef, allSections)
  const AllIcon = isAnyShown ? PanelRightClose : PanelRightOpen

  return (
    <div
      ref={barRef}
      role="group"
      aria-label={t('workspace.sections')}
      data-testid="workspace-section-bar"
      data-tooltip-side="left"
      className="flex h-full flex-none flex-col items-center gap-1 overflow-y-auto scrollbar-none rounded-xl border border-line bg-panel p-1"
    >
      {groups.map((sections, index) => (
        <Fragment key={sections[0].id}>
          {index > 0 && <span className="my-1 h-px w-5 flex-none bg-line" />}
          {sections.map(({ id, title, section }) => {
            if (!section) return null
            const { icon: Icon, isShown, setShown, badge } = section
            return (
              <HeaderIconButton
                key={id}
                label={title}
                pressed={isShown}
                onClick={() => {
                  setShown(!isShown)
                  if (!isShown) reveal(id)
                }}
                data-testid={`workspace-section-${id}`}
                className={BUTTON}
              >
                <Icon {...ICON} />
                {badge && (
                  <span className="absolute top-0.5 right-0.5 flex">
                    {badge}
                  </span>
                )}
              </HeaderIconButton>
            )
          })}
        </Fragment>
      ))}
      <HeaderIconButton
        label={t(
          isAnyShown ? 'workspace.hideSections' : 'workspace.showSections',
        )}
        onClick={toggleAll}
        data-testid="workspace-sections-toggle"
        className={`mt-auto ${BUTTON}`}
      >
        <AllIcon {...ICON} />
      </HeaderIconButton>
    </div>
  )
}
