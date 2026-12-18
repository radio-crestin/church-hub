import { inputLabel } from './inputLabel'
import { channelsText } from '../../planText/channelsText'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { compactList } from '../compactList'
import type { RecordSource } from '../types'

/** "Channels 1-3; Aux L/R"; recording sockets "In 1, 11; Aux in L/R". */
export function inputsText(
  inputs: number[],
  source: RecordSource = 'channels',
): PlanText {
  const strips = inputs.filter((i) => i <= 16)
  const aux = inputs.filter((i) => i > 16)
  const parts: PlanText[] = []
  if (strips.length) {
    parts.push(
      source === 'sockets'
        ? rawText(`In ${compactList(strips)}`)
        : channelsText(strips),
    )
  }
  if (aux.length === 2)
    parts.push(rawText(source === 'sockets' ? 'Aux in L/R' : 'Aux L/R'))
  else if (aux[0] !== undefined) parts.push(rawText(inputLabel(aux[0], source)))
  return parts.length === 1
    ? (parts[0] as PlanText)
    : text('label.list', { items: parts })
}
