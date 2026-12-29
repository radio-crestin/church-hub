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
  const agent = current?.agent === 'shell' ? undefined : current?.agent
  return (
    <div
      data-testid="mixing-terminals-row"
      className={`flex shrink-0 items-center gap-1 border-b border-line p-1.5 ${agent ? 'max-md:flex-wrap' : ''}`}
    >
      <div
        className={`flex min-w-0 items-center gap-1 ${agent ? 'max-md:w-full' : ''}`}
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
      </div>
      {current && (
        <div
          className={`ml-auto flex shrink-0 items-center gap-1 ${
            // An agent's are three: on a phone, a line of their own leaves the tabs theirs.
            agent ? 'max-md:w-full md:pl-2' : 'pl-2'
          }`}
        >
          {canRun && agent && (
            <div className="flex md:order-1">
              <ThinkingMenu key={current.id} terminal={current} agent={agent} />
            </div>
          )}
          <div className="ml-auto">
            <TerminalTools terminal={current} onSearch={onSearch} />
          </div>
          {canRun && agent && (
            <div className="md:order-2">
              <SessionModeSwitch terminal={current} switchMode={switchMode} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
