import { useTranslation } from 'react-i18next'

import { AutomationSwitch } from './AutomationSwitch'
import { OpenAutomation } from './OpenAutomation'
import type { AutomationItem } from '../../types'
import { automationSentence } from '../../utils/automationSentence'
import { plain } from '../../utils/bold'
import { problemText } from '../../utils/problemText'
import { runMoment } from '../../utils/runMoment'
import type { SentenceContext } from '../../utils/sentenceContext'
import { ProblemLine } from '../ProblemLine'
import { RichText } from '../RichText'

interface AutomationRowProps {
  item: AutomationItem
  context: SentenceContext
  onSwitch?: (enabled: boolean) => void
}

/** An automation: what it does in one sentence, how it stands, its switch, and the button that opens its settings. A press on the row opens them too. */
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

  // Its settings page would turn away whoever may not change it.
  const opens = canChange || ['mixer', 'presentations'].includes(type)

  return (
    <li
      data-testid={`automation-${item.key}`}
      className={`group relative flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0 ${opens ? 'hover:bg-hover' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <span className="block break-words text-[15px] leading-snug">
          <RichText text={sentence} dim={!enabled || paused} />
        </span>
        <span className="mt-0.5 block text-xs text-fg-hint">
          {facts.join(' · ')}
        </span>
        {problems.map((problem) => (
          <ProblemLine
            key={problem.kind}
            text={problemText(problem, context)}
          />
        ))}
      </div>
      {/* Above the row's press, with room around it: a near miss opens nothing. */}
      <span className="relative z-10 -mx-3 flex items-center self-stretch px-3">
        <AutomationSwitch
          item={item}
          sentence={plain(sentence)}
          onChange={onSwitch}
        />
      </span>
      <OpenAutomation item={item} opens={opens} sentence={plain(sentence)} />
    </li>
  )
}
