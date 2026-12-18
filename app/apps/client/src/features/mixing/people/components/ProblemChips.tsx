import { useTranslation } from 'react-i18next'

import { ToggleChip } from './ToggleChip'
import { VOICE_PROBLEMS, type VoiceProblem } from '../types'

interface ProblemChipsProps {
  value: VoiceProblem[]
  onChange: (value: VoiceProblem[]) => void
  disabled: boolean
}

/** What to watch for in a voice: each a toggle chip, the chosen ones filled grey. */
export function ProblemChips({ value, onChange, disabled }: ProblemChipsProps) {
  const { t } = useTranslation('mixing')
  const toggle = (problem: VoiceProblem) =>
    onChange(
      value.includes(problem)
        ? value.filter((p) => p !== problem)
        : [...value, problem],
    )
  return (
    <div
      role="group"
      aria-label={t('people.voice.problems')}
      className="flex flex-wrap gap-1.5"
    >
      {VOICE_PROBLEMS.map((problem) => (
        <ToggleChip
          key={problem}
          on={value.includes(problem)}
          disabled={disabled}
          onToggle={() => toggle(problem)}
          testId={`mixing-people-problem-${problem}`}
        >
          {t(`people.problems.${problem}`)}
        </ToggleChip>
      ))}
    </div>
  )
}
