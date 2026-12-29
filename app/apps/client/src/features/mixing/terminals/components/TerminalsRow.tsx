import { Plus } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { SessionModeSwitch } from './SessionModeSwitch'
import { TerminalTabs } from './TerminalTabs'
import { TerminalTools } from './TerminalTools'
import { ThinkingMenu } from './ThinkingMenu'
import { BarIconButton } from '../../components/workspace/BarIconButton'
import type { TerminalInfo } from '../types'
import { tabShortcutKeys } from '../utils/tabShortcut'

interface TerminalsRowProps {
  terminals: TerminalInfo[]
  current: TerminalInfo | undefined
  canRun: boolean
  starting: boolean
  onSelect: ComponentProps<typeof TerminalTabs>['onSelect']
  onClose: (terminal: TerminalInfo) => void
  onNew: () => void
  onSearch: () => void
  switchMode: ComponentProps<typeof SessionModeSwitch>['switchMode']
}

/** The row right above the terminal: its tabs and + (which asks what to start), then the shown one's tools, how much its agent thinks and how it is seen. */
export function TerminalsRow({
  terminals,
  current,
  canRun,
  starting,
  onSelect,
  onClose,
  onNew,
  onSearch,
  switchMode,
}: TerminalsRowProps) {
  const { t } = useTranslation('mixing')
  return (
    <div
      data-testid="mixing-terminals-row"
      className="flex shrink-0 items-center gap-1 border-b border-line p-1.5"
    >
      {terminals.length > 0 && (
        <TerminalTabs
          terminals={terminals}
          selected={current?.id ?? null}
          canRun={canRun}
          onSelect={onSelect}
          onClose={onClose}
        />
      )}
      {canRun && (
        <BarIconButton
          label={t('terminals.new.open', { shortcut: tabShortcutKeys().new })}
          testId="mixing-terminal-new"
          disabled={starting}
          onClick={onNew}
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden />
        </BarIconButton>
      )}
      {current && (
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-2">
          <TerminalTools terminal={current} onSearch={onSearch} />
          {canRun && current.agent !== 'shell' && (
            <>
              <ThinkingMenu
                key={current.id}
                terminal={current}
                agent={current.agent}
              />
              <SessionModeSwitch terminal={current} switchMode={switchMode} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
