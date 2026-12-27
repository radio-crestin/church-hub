import { useTranslation } from 'react-i18next'

import { MixerCheck } from './MixerCheck'
import { draftWhat } from '../../../draft/draftWhat'
import { isSameSetting } from '../../../draft/isSameSetting'
import type { Draft } from '../../../draft/types'
import { useSentences } from '../../../hooks/useSentences'
import type { AutomationItem } from '../../../types'
import { automationSentence } from '../../../utils/automationSentence'
import { plain } from '../../../utils/bold'
import { problemText } from '../../../utils/problemText'
import { ProblemLine } from '../../ProblemLine'
import { RichText } from '../../RichText'

interface CheckCardProps {
  draft: Draft
  /** Every automation there is, to say which setting this one replaces. */
  items: AutomationItem[]
  /** The one being changed; undefined for a new one. */
  saved?: AutomationItem
  /** This person may move the mixer, so may try it. */
  canTry: boolean
}

/** The automation in plain words as it is being made, what it would change now, and a try. */
export function CheckCard({ draft, items, saved, canTry }: CheckCardProps) {
  const { t } = useTranslation('automations')
  const context = useSentences()(draft.mixer)
  const what = draftWhat(draft)
  const sentence = what && automationSentence(what, context)
  const replaced = what && items.find((item) => isSameSetting(item.what, what))
  const before = replaced && automationSentence(replaced.what, context)

  return (
    <section
      aria-label={t('editor.check.title')}
      data-testid="automation-check"
      className="rounded-xl border border-line bg-panel p-4"
    >
      <h2 className="text-[15px] font-semibold text-fg">
        {t('editor.check.title')}
      </h2>
      <p
        data-testid="automation-words"
        className="mt-2 break-words text-[17px] leading-relaxed"
      >
        {sentence ? (
          <RichText text={sentence} />
        ) : (
          <span className="text-fg-hint">{t('editor.check.empty')}</span>
        )}
      </p>
      {before && before !== sentence && (
        <p className="mt-2 text-sm text-fg-hint">
          {t('editor.do.replaces', { sentence: plain(before) })}
        </p>
      )}
      {saved?.problems.map((problem) => (
        <ProblemLine key={problem.kind} text={problemText(problem, context)} />
      ))}
      {canTry && draft.act === 'mixer' && draft.values.length > 0 && (
        <MixerCheck mixer={draft.mixer} values={draft.values} />
      )}
    </section>
  )
}
