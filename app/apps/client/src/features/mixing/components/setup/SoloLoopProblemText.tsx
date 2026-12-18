import { useTranslation } from 'react-i18next'

import type { SoloLoopProblem } from '../../types'
import { formatDb } from '../../utils/formatDb'

/** One thing unsafe about the solo loop, in the person's language. */
export function SoloLoopProblemText({ problem }: { problem: SoloLoopProblem }) {
  const { t } = useTranslation('mixing')
  const channel = problem.channel
  switch (problem.kind) {
    case 'send':
      return t('setup.soloLoop.problem.send', {
        channel,
        db: formatDb(problem.send?.db ?? 0),
        what: problem.send
          ? t(`strip.${problem.send.to.kind}`, {
              number: problem.send.to.number,
            })
          : '',
      })
    case 'dca':
      return t('setup.soloLoop.problem.dca', {
        channel,
        dcas: (problem.dcas ?? []).join(', '),
      })
    default:
      return t(`setup.soloLoop.problem.${problem.kind}`, { channel })
  }
}
