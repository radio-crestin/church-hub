import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GuideMeButton } from './GuideMeButton'
import { PlaybookChecklist } from './PlaybookChecklist'
import { PlaybookConversation } from './PlaybookConversation'
import { PlaybookRunStatus } from './PlaybookRunStatus'
import { SundayPlaybookRow } from './SundayPlaybookRow'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useTerminals } from '../../../terminals/hooks/useTerminals'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useSundayStatus } from '../../hooks/usePlaybookStatus'
import type { PlaybookDetail } from '../../playbookTypes'
import { firstPlaybookToShow } from '../../utils/firstPlaybookToShow'
import { playbookSessionOf } from '../../utils/playbookSessionOf'
import { rememberGuidedSession } from '../../utils/rememberGuidedSession'

/**
 * The agent pane's Sunday section. While a session here runs the open
 * playbook, its chat, the checklist pinned on top. Otherwise the six
 * playbooks in order with how far each is today, and the open one as a
 * checklist (ticked by Church Hub, the agent or by hand, each step's mixer,
 * where it is done), with Guide me to have an agent run it, here.
 */
export function SundayPanel() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const sunday = useSundayStatus()
  const playbooks = sunday.data?.playbooks ?? []
  const others = sunday.data?.others ?? []
  const [chosen, setChosen] = useState<string | null>(null)
  const [listing, setListing] = useState(false)
  const terminals = useTerminals(true).data
  const all = [...others, ...playbooks]
  const openId =
    (chosen && all.some((playbook) => playbook.id === chosen)
      ? chosen
      : null) ?? firstPlaybookToShow(all)
  const open = all.find((playbook) => playbook.id === openId)
  const detail = useMixingTool<PlaybookDetail>(
    'playbooks',
    'get_playbook',
    { id: openId },
    Boolean(openId),
  )
  if (playbooks.length === 0) return null
  const sessionId = open ? playbookSessionOf(open) : null
  const session = terminals?.terminals.find(
    (terminal) => terminal.id === sessionId && terminal.running,
  )
  if (session && !listing) {
    return (
      <PlaybookConversation
        terminal={session}
        canRun={terminals?.canRun ?? false}
        onBack={() => setListing(true)}
      />
    )
  }
  const choose = (id: string) => {
    setChosen(id)
    setListing(false)
  }
  return (
    <div data-testid="mixing-sunday" className="flex flex-col gap-3">
      <ol
        aria-label={t('agents.playbooks.sunday.label')}
        className="-mx-2 flex flex-col"
      >
        {playbooks.map((playbook, i) => (
          <SundayPlaybookRow
            key={playbook.id}
            number={i + 1}
            playbook={playbook}
            selected={playbook.id === openId}
            onSelect={() => choose(playbook.id)}
          />
        ))}
      </ol>
      {others.length > 0 && (
        <ul
          aria-label={t('agents.playbooks.sunday.others')}
          className="-mx-2 -mt-2 flex flex-col"
        >
          {others.map((playbook) => (
            <SundayPlaybookRow
              key={playbook.id}
              playbook={playbook}
              selected={playbook.id === openId}
              onSelect={() => choose(playbook.id)}
            />
          ))}
        </ul>
      )}
      {open && detail.data && (
        <div
          data-testid="mixing-sunday-open"
          data-playbook={open.id}
          className="flex flex-col gap-2 border-t border-line pt-3"
        >
          <div className="flex flex-col gap-0.5">
            <h4 className="text-sm font-medium text-fg">{open.title}</h4>
            <p className="text-xs text-fg-hint">
              <PlaybookRunStatus run={open.run ?? undefined} />
            </p>
          </div>
          <GuideMeButton
            prompt={detail.data.launchPrompt}
            run={open.run}
            onShow={(id) => {
              rememberGuidedSession(open.id, id)
              choose(open.id)
            }}
          />
          <PlaybookChecklist
            playbookId={open.id}
            steps={detail.data.steps}
            status={open}
            canMark={canControl}
            compact
          />
        </div>
      )}
    </div>
  )
}
