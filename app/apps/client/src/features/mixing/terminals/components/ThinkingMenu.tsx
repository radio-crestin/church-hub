import { Brain } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ActionMenu } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { useThinkingOptions } from '../../agents/hooks/useThinkingOptions'
import type { ThinkingAgent, ThinkingLevel } from '../../agents/thinkingLevels'
import { useTerminalActions } from '../hooks/useTerminalActions'
import type { TerminalInfo } from '../types'

interface ThinkingMenuProps {
  terminal: TerminalInfo
  agent: ThinkingAgent
}

/**
 * How much the shown agent thinks, in the tabs' row beside how it is seen
 * (on a phone, its icon only). A conversation takes another level as it runs;
 * a running terminal has to start again for it, so it asks first.
 */
export function ThinkingMenu({ terminal, agent }: ThinkingMenuProps) {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const { setThinking } = useTerminalActions()
  const [asking, setAsking] = useState<ThinkingLevel | null>(null)
  const options = useThinkingOptions()(agent)
  const nameOf = (level: ThinkingLevel | null) =>
    options.find(({ value }) => value === level)?.label ?? ''
  const shown = setThinking.isPending
    ? setThinking.variables.level
    : terminal.thinking

  const change = (level: ThinkingLevel) =>
    setThinking.mutate(
      { id: terminal.id, level },
      {
        onError: (error) =>
          showToast(
            t('terminals.thinking.failed', { reason: error.message }),
            'error',
          ),
      },
    )
  return (
    <>
      <ActionMenu
        label={t('terminals.thinking.label', { level: nameOf(shown) })}
        testId="mixing-thinking"
        items={options.map(({ value, label, description }) => ({
          id: value,
          label,
          description,
          active: value === shown,
          testId: `mixing-thinking-${value}`,
          onSelect: () => {
            if (value === terminal.thinking) return
            if (terminal.mode === 'terminal' && terminal.running) {
              setAsking(value)
            } else change(value)
          },
        }))}
      >
        <Brain
          size={14}
          strokeWidth={1.75}
          aria-hidden
          // Alone on a phone: as wide as a finger.
          className="shrink-0 max-md:mx-1.75"
        />
        <span className="text-xs font-medium max-md:sr-only">
          {nameOf(shown)}
        </span>
      </ActionMenu>
      <ConfirmModal
        isOpen={asking !== null}
        title={t('terminals.thinking.confirm.title', {
          label: terminal.label,
          level: nameOf(asking),
        })}
        message={t(
          terminal.resumes
            ? 'terminals.thinking.confirm.resumes'
            : 'terminals.thinking.confirm.forgets',
        )}
        confirmLabel={t('terminals.thinking.confirm.start')}
        testId="mixing-thinking-confirm"
        onConfirm={() => {
          if (asking) change(asking)
          setAsking(null)
        }}
        onCancel={() => setAsking(null)}
      />
    </>
  )
}
