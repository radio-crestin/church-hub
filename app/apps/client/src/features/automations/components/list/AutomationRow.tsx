import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AutomationSwitch } from './AutomationSwitch'
import type { AutomationItem } from '../../types'
import { automationSentence } from '../../utils/automationSentence'
import { plain } from '../../utils/bold'
import { problemText } from '../../utils/problemText'
import { runMoment } from '../../utils/runMoment'
import type { SentenceContext } from '../../utils/sentenceContext'
import { settingsPlace } from '../../utils/settingsPlace'
import { ProblemLine } from '../ProblemLine'
import { RichText } from '../RichText'

interface AutomationRowProps {
  item: AutomationItem
  context: SentenceContext
  onSwitch?: (enabled: boolean) => void
}

/** An automation: what it does in one sentence, how it stands, and its switch. A press opens its settings. */
export function AutomationRow({ item, context, onSwitch }: AutomationRowProps) {
  const { t, i18n } = useTranslation('automations')
  const { what, type, enabled, paused, lastRunAt, canChange, problems } = item
  const sentence = automationSentence(what, context)

  // A mixer Church Hub no longer has goes unnamed: the problem below says it.
  const mixerName =
    what.kind === 'mixer' && (what.mixer ? what.mixer.name : t('row.anyMixer'))
  const facts = [
    ...(mixerName ? [mixerName] : []),
    !enabled
      ? t('row.off')
      : paused
        ? t('pause.paused')
        : lastRunAt === null
          ? t('row.never')
          : t('row.last', { when: runMoment(lastRunAt, i18n.language, t) }),
    ...(canChange ? [] : [t('row.readOnly')]),
  ]

  const body = (
    <>
      <span className="block break-words text-[15px] leading-snug">
        <RichText text={sentence} dim={!enabled || paused} />
      </span>
      <span className="mt-0.5 block text-xs text-fg-hint">
        {facts.join(' · ')}
      </span>
      {problems.map((problem) => (
        <ProblemLine key={problem.kind} text={problemText(problem, context)} />
      ))}
    </>
  )
  // Its settings page would turn away whoever may not change it.
  const opens = canChange || ['mixer', 'presentations'].includes(type)

  return (
    <li
      data-testid={`automation-${item.key}`}
      className={`flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0 ${opens ? 'hover:bg-hover' : ''}`}
    >
      {opens ? (
        <Link
          {...settingsPlace(item)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md focus:outline-none focus-visible:ring-1 focus-visible:ring-focus"
        >
          <span className="min-w-0 flex-1">{body}</span>
          <ChevronRight
            aria-hidden
            strokeWidth={1.5}
            className="h-4 w-4 shrink-0 text-fg-hint"
          />
        </Link>
      ) : (
        <span className="min-w-0 flex-1">{body}</span>
      )}
      <AutomationSwitch
        item={item}
        sentence={plain(sentence)}
        onChange={onSwitch}
      />
    </li>
  )
}
