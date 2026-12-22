import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { createLogger } from '~/utils/logger'
import { AgentModeLine } from './AgentModeLine'
import { CopyButton } from '../../agents/components/connect/CopyButton'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingNotice } from '../../components/MixingNotice'
import {
  DEFAULT_COLS,
  DEFAULT_ROWS,
  INSTALL_HINTS,
  LAST_AGENT_KEY,
} from '../constants'
import { useTerminalActions } from '../hooks/useTerminalActions'
import { useTerminalAgents } from '../hooks/useTerminalAgents'
import {
  TERMINAL_AGENTS,
  type TerminalAgent,
  type TerminalInfo,
} from '../types'

const FOLDERS = ['own', 'choose'] as const

interface NewTerminalCardProps {
  onStarted: (terminal: TerminalInfo) => void
  onCancel?: () => void
}

/**
 * A new session (AI Mixing's agent picker): Claude Code, Codex or this
 * computer's shell, working in a folder of its own (with the MCP config and
 * the know-how) or one the person names. An agent starts in the permission
 * mode Settings › Mixing › AI agents sets for it.
 */
const logger = createLogger('mixing:terminals')

export function NewTerminalCard({ onStarted, onCancel }: NewTerminalCardProps) {
  const { t } = useTranslation('mixing')
  const agents = useTerminalAgents(true)
  const { start } = useTerminalActions()
  const [agent, setAgent] = useState<TerminalAgent>(
    () =>
      (localStorage.getItem(LAST_AGENT_KEY) as TerminalAgent | null) ??
      'claude-code',
  )
  const [folderMode, setFolderMode] = useState<(typeof FOLDERS)[number]>('own')
  const [folder, setFolder] = useState('')
  const chosen = agents.data?.find((entry) => entry.agent === agent)
  const missing = chosen !== undefined && !chosen.available

  // The list can show the new session (and this form close) before the
  // answer arrives, so the result comes from the promise, which still
  // resolves then; mutate's own onSuccess would not. A refusal shows here
  // through start.error.
  const submit = async () => {
    localStorage.setItem(LAST_AGENT_KEY, agent)
    const terminal = await start
      .mutateAsync({
        agent,
        folder: folderMode === 'choose' ? folder : null,
        // An agent opens as a conversation; its terminal is a switch away.
        mode: 'conversation',
        cols: DEFAULT_COLS,
        rows: DEFAULT_ROWS,
      })
      .catch((error: Error) => {
        logger.warn('Starting a terminal failed', error.message)
        return null
      })
    if (terminal) onStarted(terminal)
  }

  return (
    <SettingsSection
      title={t('terminals.new.title')}
      description={t('terminals.new.description')}
      testId="mixing-terminal-new-card"
    >
      <form
        className="@container flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {/* In two columns, the folder and the permissions stack beside the agent. */}
        <div className="grid gap-4 @2xl:grid-cols-2 @2xl:grid-rows-[auto_1fr] @5xl:grid-cols-3 @5xl:grid-rows-none">
          <Field
            label={t('terminals.new.agent')}
            className="@2xl:row-span-2 @5xl:row-span-1"
          >
            <SegmentedTabs
              label={t('terminals.new.agent')}
              options={TERMINAL_AGENTS}
              value={agent}
              onChange={setAgent}
              optionLabel={(option) =>
                option === 'shell'
                  ? (agents.data?.find((entry) => entry.agent === 'shell')
                      ?.label ?? t('terminals.agents.shell'))
                  : t(`terminals.agents.${option}`)
              }
              testId="mixing-terminal-agent"
            />
            {missing && agent !== 'shell' && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-fg-hint">
                <span>{t('terminals.new.missing')}</span>
                <code className="rounded-md bg-field px-2 py-1 font-mono text-xs text-fg">
                  {INSTALL_HINTS[agent]}
                </code>
                <CopyButton text={INSTALL_HINTS[agent]} />
              </div>
            )}
          </Field>
          <Field label={t('terminals.new.folder')}>
            <SegmentedTabs
              label={t('terminals.new.folder')}
              options={FOLDERS}
              value={folderMode}
              onChange={setFolderMode}
              optionLabel={(option) => t(`terminals.new.folders.${option}`)}
              testId="mixing-terminal-folder"
            />
            {folderMode === 'choose' ? (
              <Input
                value={folder}
                onChange={(event) => setFolder(event.target.value)}
                placeholder={t('terminals.new.folderPlaceholder')}
                aria-label={t('terminals.new.folderPath')}
                data-testid="mixing-terminal-folder-path"
                className="max-w-md font-mono max-md:h-11"
              />
            ) : (
              <p className="text-sm text-fg-hint">
                {t('terminals.new.ownFolder')}
              </p>
            )}
          </Field>
          {agent !== 'shell' && (
            <Field label={t('terminals.new.permissions')}>
              <AgentModeLine agent={agent} />
            </Field>
          )}
        </div>
        {start.error && (
          <div role="alert">
            <MixingNotice icon={TriangleAlert}>
              {t('terminals.new.failed', { error: start.error.message })}
            </MixingNotice>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={start.isPending || missing}
            data-testid="mixing-terminal-start"
            className="max-md:h-11"
          >
            {t('terminals.new.start')}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              className="max-md:h-11"
            >
              {t('terminals.new.cancel')}
            </Button>
          )}
        </div>
      </form>
    </SettingsSection>
  )
}

function Field({
  label,
  className = '',
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${className}`}>
      <span className="text-sm font-medium text-fg">{label}</span>
      {children}
    </div>
  )
}
