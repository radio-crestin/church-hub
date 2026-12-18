import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GuideMeButton } from './GuideMeButton'
import { PlaybookChecklist } from './PlaybookChecklist'
import { PlaybookRunStatus } from './PlaybookRunStatus'
import { SundayPlaybookRow } from './SundayPlaybookRow'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useMixingTool } from '../../hooks/useMixingTool'
import { useSundayStatus } from '../../hooks/usePlaybookStatus'
import type { PlaybookDetail, PlaybookStatus } from '../../playbookTypes'

/** The playbook to show first: one someone runs now, else the first with steps still to do. */
function firstToShow(playbooks: PlaybookStatus[]): string | undefined {
  return (
    playbooks.find((playbook) => playbook.run)?.id ??
    playbooks.find((playbook) => playbook.doneCount < playbook.steps.length)
      ?.id ??
    playbooks.at(-1)?.id
  )
}

/**
 * The agent pane's Sunday: its six playbooks in order with how far each is
 * today, and the open one as a checklist (ticked by Church Hub, the agent or
 * by hand, each step's mixer, where it is done), with Guide me to have an
 * agent run it, or its chat while one does.
 */
export function SundayPanel() {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const sunday = useSundayStatus()
  const playbooks = sunday.data?.playbooks ?? []
  const others = sunday.data?.others ?? []
  const [chosen, setChosen] = useState<string | null>(null)
  const all = [...others, ...playbooks]
  const openId =
    (chosen && all.some((playbook) => playbook.id === chosen)
      ? chosen
      : null) ?? firstToShow(all)
  const open = all.find((playbook) => playbook.id === openId)
  const detail = useMixingTool<PlaybookDetail>(
    'playbooks',
    'get_playbook',
    { id: openId },
    Boolean(openId),
  )
  if (playbooks.length === 0) return null
  return (
    <section
      aria-labelledby="mixing-sunday-title"
      data-testid="mixing-sunday"
      className="flex shrink-0 flex-col gap-3 border-b border-line pb-3"
    >
      <h3 id="mixing-sunday-title" className="text-sm font-semibold text-fg">
        {t('agents.playbooks.sunday.title')}
      </h3>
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
            onSelect={() => setChosen(playbook.id)}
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
              onSelect={() => setChosen(playbook.id)}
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
          <GuideMeButton prompt={detail.data.launchPrompt} run={open.run} />
          <PlaybookChecklist
            playbookId={open.id}
            steps={detail.data.steps}
            status={open}
            canMark={canControl}
            compact
          />
        </div>
      )}
    </section>
  )
}
