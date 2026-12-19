import { lazy, Suspense } from 'react'

import { BeforeAfterView } from './BeforeAfterView'
import { ChecklistInput } from './ChecklistInput'
import { ChoiceCardsInput } from './ChoiceCardsInput'
import { LevelTargetView } from './LevelTargetView'
import { MicPlacementView } from './MicPlacementView'
import { NumberInput } from './NumberInput'
import { StagePositionView } from './StagePositionView'
import { ShownControl } from '../../shown/components/ShownControl'
import type { ShownUi, UiAnswer } from '../types'

// Agent-made components cost nothing until one is shown.
const CustomFrame = lazy(() => import('./CustomFrame'))

interface QuestionUiProps {
  ui: ShownUi
  /** Answered, or only explaining: nothing to choose. */
  disabled: boolean
  /** The answer it gives so far (a stage's pick). */
  answer: UiAnswer
  onAnswer: (answer: UiAnswer) => void
}

/** A component an agent shows with a question or as an explanation, by its type. */
export function QuestionUi(props: QuestionUiProps) {
  return (
    <div data-testid="question-ui" data-ui-type={props.ui.type}>
      <QuestionUiOfType {...props} />
    </div>
  )
}

function QuestionUiOfType({ ui, disabled, answer, onAnswer }: QuestionUiProps) {
  switch (ui.type) {
    case 'mic-placement':
      return <MicPlacementView ui={ui} />
    case 'stage-position':
      return (
        <StagePositionView
          ui={ui}
          disabled={disabled}
          answer={answer}
          onAnswer={onAnswer}
        />
      )
    case 'eq-curve':
    case 'knob':
    case 'dynamics':
    case 'strip':
    case 'geq':
    case 'ringout':
      return <ShownControl ui={ui} />
    case 'level-target':
      return <LevelTargetView ui={ui} />
    case 'before-after':
      return <BeforeAfterView ui={ui} />
    case 'choice-cards':
      return (
        <ChoiceCardsInput ui={ui} disabled={disabled} onAnswer={onAnswer} />
      )
    case 'number':
      return <NumberInput ui={ui} disabled={disabled} onAnswer={onAnswer} />
    case 'checklist':
      return <ChecklistInput ui={ui} disabled={disabled} onAnswer={onAnswer} />
    case 'custom':
      return (
        <Suspense fallback={<div className="min-h-11" />}>
          <CustomFrame ui={ui} disabled={disabled} onAnswer={onAnswer} />
        </Suspense>
      )
  }
}
