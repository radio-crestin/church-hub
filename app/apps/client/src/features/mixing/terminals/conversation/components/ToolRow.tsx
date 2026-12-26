import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ConversationItem } from '../types'
import { toolName } from '../utils/toolName'

type ToolItem = Extract<ConversationItem, { kind: 'tool' }>

interface ToolRowProps {
  item: ToolItem
  /** Opens what agents changed on the mixer, for the tools that can. */
  onOpenChanges: () => void
}

/**
 * A tool the agent ran, folded to one line (its name, its command or file,
 * whether it ran); opened, its result. A tool that can write to the mixer
 * links, once it ran, to the changes agents made.
 */
export function ToolRow({ item, onOpenChanges }: ToolRowProps) {
  const { t } = useTranslation('mixing')
  const [open, setOpen] = useState(false)
  const name = toolName(item.name)
  const label = name.mixing
    ? t('terminals.conversation.mixingTool', { tool: name.tool })
    : name.server
      ? `${name.server} · ${name.tool}`
      : name.tool
  const Icon =
    item.status === 'running'
      ? LoaderCircle
      : item.status === 'failed'
        ? CircleAlert
        : CircleCheck
  return (
    <div
      data-testid="mixing-conversation-tool"
      data-status={item.status}
      className="max-w-[min(100%,48rem)] rounded-lg border border-line"
    >
      <button
        type="button"
        aria-expanded={open}
        disabled={item.output === null}
        onClick={() => setOpen(!open)}
        className="flex min-h-9 w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:min-h-11"
      >
        <ChevronRight
          size={14}
          strokeWidth={1.75}
          aria-hidden
          className={`shrink-0 text-fg-hint transition-transform ${open ? 'rotate-90' : ''} ${item.output === null ? 'invisible' : ''}`}
        />
        <span className="shrink-0 font-medium text-fg">{label}</span>
        <span className="min-w-0 truncate font-mono text-xs text-fg-label">
          {item.detail}
        </span>
        <Icon
          size={14}
          strokeWidth={1.75}
          aria-label={t(`terminals.conversation.toolStatus.${item.status}`)}
          className={`ml-auto shrink-0 ${
            item.status === 'running'
              ? 'animate-spin text-fg-hint motion-reduce:animate-none'
              : item.status === 'failed'
                ? 'text-fg'
                : 'text-ok'
          }`}
        />
      </button>
      {open && item.output !== null && (
        <pre className="max-h-72 overflow-auto border-t border-line px-3 py-2 font-mono text-xs leading-5 whitespace-pre-wrap text-fg-body">
          {item.output || t('terminals.conversation.noOutput')}
        </pre>
      )}
      {item.writesMixer && item.status === 'done' && (
        <button
          type="button"
          onClick={onOpenChanges}
          data-testid="mixing-conversation-open-changes"
          className="flex h-8 items-center gap-1 border-t border-line px-3 text-xs text-fg-label hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus w-full max-md:h-11"
        >
          {t('terminals.conversation.seeChanges')}
          <ChevronRight size={12} strokeWidth={1.75} aria-hidden />
        </button>
      )}
    </div>
  )
}
