import { Eye } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type {
  AgentPaneSection,
  AgentPaneSectionId,
} from '../../agents/paneLayoutTypes'

interface HiddenSectionsProps {
  hidden: AgentPaneSection[]
  onShow: (id: AgentPaneSectionId) => void
}

/** Under the agent pane: the sections hidden, each with Show to bring it back. */
export function HiddenSections({ hidden, onShow }: HiddenSectionsProps) {
  const { t } = useTranslation('mixing')
  if (hidden.length === 0) return null
  return (
    <div
      data-testid="mixing-agent-hidden"
      className="flex shrink-0 flex-wrap items-center gap-1 border-t border-line px-3 py-2 text-xs text-fg-hint"
    >
      <span className="mr-1">{t('agents.pane.hidden')}</span>
      {hidden.map((section) => (
        <button
          key={section.id}
          type="button"
          onClick={() => onShow(section.id)}
          data-testid={`mixing-agent-show-${section.id}`}
          className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg hover:bg-hover focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
        >
          <Eye aria-hidden="true" strokeWidth={1.5} className="h-3.5 w-3.5" />
          {t('agents.pane.show', {
            section: t(`agents.pane.sections.${section.id}`),
          })}
        </button>
      ))}
    </div>
  )
}
