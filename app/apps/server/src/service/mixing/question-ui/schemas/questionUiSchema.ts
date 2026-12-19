import { z } from 'zod'

import { beforeAfterSchema } from './beforeAfter'
import { checklistSchema } from './checklist'
import { choiceCardsSchema } from './choiceCards'
import { customUiSchema } from './custom'
import { eqCurveSchema } from './eqCurve'
import { levelTargetSchema } from './levelTarget'
import { micPlacementSchema } from './micPlacement'
import { numberInputSchema } from './numberInput'
import { stagePositionSchema } from './stagePosition'

/** A component shown with a question or as an explanation, by its type. */
export const questionUiSchema = z
  .discriminatedUnion('type', [
    micPlacementSchema,
    stagePositionSchema,
    eqCurveSchema,
    levelTargetSchema,
    beforeAfterSchema,
    choiceCardsSchema,
    numberInputSchema,
    checklistSchema,
    customUiSchema,
  ])
  .describe(
    'A component the app draws: mic-placement (where and how to place a mic, top and side), stage-position (who and what stands where; pick: the person taps a spot), eq-curve, level-target, before-after, choice-cards, number (a slider), checklist, or custom (your own TSX + Tailwind). The know-how prompt `question-ui` has examples.',
  )

export type QuestionUiInput = z.infer<typeof questionUiSchema>
