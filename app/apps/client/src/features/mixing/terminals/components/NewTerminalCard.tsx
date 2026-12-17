import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Input } from '~/ui/input'
import { createLogger } from '~/utils/logger'
import { CopyButton } from '../../agents/components/connect/CopyButton'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingNotice } from '../../components/MixingNotice'
import { SetupCard } from '../../components/setup/SetupCard'
import { DEFAULT_COLS, DEFAULT_ROWS, INSTALL_HINTS } from '../constants'
import { useTerminalActions } from '../hooks/useTerminalActions'
import { useTerminalAgents } from '../hooks/useTerminalAgents'
import {
  AGENT_PERMISSION_MODES,
  type AgentPermissionMode,
  TERMINAL_AGENTS,
  type TerminalAgent,
  type TerminalInfo,
} from '../types'

const LAST_AGENT_KEY = 'church-hub-terminal-agent'
const FOLDERS = ['own', 'choose'] as const

interface NewTerminalCardProps {
  onStarted: (terminal: TerminalInfo) => void
  onCancel?: () => void
}

/**
 * A new session (AI Mixing's agent picker): Claude Code, Codex or this
 * computer's shell, working in a folder of its own (with the MCP config and
 * the know-how) or one the person names, and, for an agent, how much it may
 * do without asking.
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
  const [permissions, setPermissions] = useState<AgentPermissionMode>('edits')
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
        permissions,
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
    <SetupCard
      title={t('terminals.new.title')}
      description={t('terminals.new.description')}
      testId="mixing-terminal-new-card"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Field label={t('terminals.new.agent')}>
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
            <SegmentedTabs
              label={t('terminals.new.permissions')}
              options={AGENT_PERMISSION_MODES}
              value={permissions}
              onChange={setPermissions}
              optionLabel={(option) => t(`terminals.permissions.${option}`)}
              testId="mixing-terminal-permissions"
            />
            <p className="text-sm text-fg-hint">
              {t(`terminals.permissions.hint.${permissions}`)}
            </p>
          </Field>
        )}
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
    </SetupCard>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-fg">{label}</span>
      {children}
    </div>
  )
}
