import { z } from 'zod'

import { beforeAfterSchema } from './beforeAfter'
import { checklistSchema } from './checklist'
import { choiceCardsSchema } from './choiceCards'
import { customUiSchema } from './custom'
import { dynamicsSchema } from './dynamics'
import { eqCurveSchema } from './eqCurve'
import { geqSchema } from './geq'
import { knobSchema } from './knob'
import { levelTargetSchema } from './levelTarget'
import { micPlacementSchema } from './micPlacement'
import { numberInputSchema } from './numberInput'
import { ringoutSchema } from './ringout'
import { stagePositionSchema } from './stagePosition'
import { stripSchema } from './strip'

/** A component shown with a question or as an explanation, by its type. */
export const questionUiSchema = z
  .discriminatedUnion('type', [
    micPlacementSchema,
    stagePositionSchema,
    eqCurveSchema,
    knobSchema,
    dynamicsSchema,
    stripSchema,
    geqSchema,
    ringoutSchema,
    levelTargetSchema,
    beforeAfterSchema,
    choiceCardsSchema,
    numberInputSchema,
    checklistSchema,
    customUiSchema,
  ])
  .describe(
    "A component the app draws: mic-placement (where and how to place a mic, top and side), stage-position (who and what stands where; pick: the person taps a spot), the mixer's own controls as a picture (eq-curve, knob, dynamics: a compressor's or gate's curve, strip: fader, pan and mute, geq: a graphic EQ, ringout: feedback and its notches; each draws before → after, and `of: \"channel:3\"` draws it from the console as it is now), level-target, before-after, choice-cards, number (a slider), checklist, or custom (your own TSX + Tailwind). The pictures never change the mixer. The know-how prompt `question-ui` has examples.",
  )

export type QuestionUiInput = z.infer<typeof questionUiSchema>
