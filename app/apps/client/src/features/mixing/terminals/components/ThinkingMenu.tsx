import { useNavigate } from '@tanstack/react-router'
import { Brain } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { highlightSetting } from '~/features/settings/search/highlightSetting'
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
 * How much the shown agent thinks, in the tabs' row beside how it is seen. A conversation takes another level as it runs;
 * a running terminal has to start again for it, so it asks first.
 */
export function ThinkingMenu({ terminal, agent }: ThinkingMenuProps) {
  const { t } = useTranslation('mixing')
  const navigate = useNavigate()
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
        items={[
          ...options.map(({ value, label, description }) => ({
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
          })),
          {
            id: 'new-agents',
            label: t('terminals.thinking.others.label'),
            description: t('terminals.thinking.others.description'),
            testId: 'mixing-thinking-new-agents',
            onSelect: () => {
              void navigate({ to: '/settings/mixing/agents' })
              highlightSetting(t('agents.thinking.title'))
            },
          },
        ]}
      >
        <Brain size={14} strokeWidth={1.75} aria-hidden />
        <span className="text-xs font-medium">{nameOf(shown)}</span>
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
