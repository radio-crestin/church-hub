import { resolveDynamics } from './resolveDynamics'
import { resolveEqCurve } from './resolveEqCurve'
import { resolveGeq } from './resolveGeq'
import { resolveKnob } from './resolveKnob'
import { resolveRingout } from './resolveRingout'
import { resolveStrip } from './resolveStrip'
import type { QuestionUiInput } from '../schemas/questionUiSchema'
import type { ShownControlUi } from '../types'

type ControlInput = Extract<QuestionUiInput, { type: ShownControlUi['type'] }>

const CONTROL_TYPES = new Set<string>([
  'eq-curve',
  'knob',
  'dynamics',
  'strip',
  'geq',
  'ringout',
])

/** The ui is one of the mixer's own controls, drawn as a picture. */
export function isControlUi(ui: QuestionUiInput): ui is ControlInput {
  return CONTROL_TYPES.has(ui.type)
}

/** A mixer control with every value it draws: what `of` names read from the console now. */
export async function resolveControlUi(
  ui: ControlInput,
): Promise<ShownControlUi> {
  switch (ui.type) {
    case 'eq-curve':
      return resolveEqCurve(ui)
    case 'knob':
      return resolveKnob(ui)
    case 'dynamics':
      return resolveDynamics(ui)
    case 'strip':
      return resolveStrip(ui)
    case 'geq':
      return resolveGeq(ui)
    case 'ringout':
      return resolveRingout(ui)
  }
}
