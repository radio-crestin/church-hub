import { inputLabel } from './inputLabel'
import { compactList } from '../compactList'
import type { RecordSource } from '../types'

/** "Ch 1-3, Aux L/R"; recording sockets "In 1, 11, Aux in L/R". */
export function inputsText(
  inputs: number[],
  source: RecordSource = 'channels',
): string {
  const strips = inputs.filter((i) => i <= 16)
  const aux = inputs.filter((i) => i > 16)
  const parts = strips.length
    ? [`${source === 'sockets' ? 'In' : 'Ch'} ${compactList(strips)}`]
    : []
  if (aux.length === 2)
    parts.push(source === 'sockets' ? 'Aux in L/R' : 'Aux L/R')
  else if (aux[0] !== undefined) parts.push(inputLabel(aux[0], source))
  return parts.join(', ')
}
