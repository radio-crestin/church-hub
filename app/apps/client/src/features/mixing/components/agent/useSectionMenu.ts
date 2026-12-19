import {
  ArrowDown,
  ArrowUp,
  EyeOff,
  PanelBottom,
  PanelTop,
  RotateCcw,
} from 'lucide-react'
import { createElement } from 'react'
import { useTranslation } from 'react-i18next'

import type { ActionMenuItem } from '~/ui/menu'
import type {
  AgentPaneLayoutChange,
  AgentPaneSection,
} from '../../agents/paneLayoutTypes'
import { moveSection } from '../../agents/utils/moveSection'

const icon = (Icon: typeof ArrowUp) =>
  createElement(Icon, { strokeWidth: 1.5, className: 'h-4 w-4' })

/** A section's Arrange menu: up, down, to the other half, hide, and the default layout. */
export function useSectionMenu(
  sections: AgentPaneSection[],
  change: (layoutChange: AgentPaneLayoutChange) => void,
  reset: () => void,
) {
  const { t } = useTranslation('mixing')
  return (section: AgentPaneSection): ActionMenuItem[] => {
    const up = moveSection(sections, section.id, -1)
    const down = moveSection(sections, section.id, 1)
    const other = section.place === 'top' ? 'bottom' : 'top'
    const item = (
      id: string,
      Icon: typeof ArrowUp,
      onSelect: () => void,
      disabled = false,
    ): ActionMenuItem => ({
      id,
      label: t(`agents.pane.${id}`),
      icon: icon(Icon),
      onSelect,
      disabled,
      testId: `mixing-agent-section-${section.id}-${id}`,
    })
    return [
      item('moveUp', ArrowUp, () => change({ order: up }), up.length === 0),
      item(
        'moveDown',
        ArrowDown,
        () => change({ order: down }),
        down.length === 0,
      ),
      other === 'bottom'
        ? item('toBottom', PanelBottom, () =>
            change({ sections: [{ id: section.id, place: 'bottom' }] }),
          )
        : item('toTop', PanelTop, () =>
            change({ sections: [{ id: section.id, place: 'top' }] }),
          ),
      item('hide', EyeOff, () =>
        change({ sections: [{ id: section.id, shown: false }] }),
      ),
      item('reset', RotateCcw, reset),
    ]
  }
}
