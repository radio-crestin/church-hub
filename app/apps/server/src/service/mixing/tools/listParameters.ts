import type { ParameterMetadata } from '@church-hub/mixer-osc'

import { getMixingStatus } from '../console/consoleConnection'
import { consoleParameters } from '../console/consoleParameters'
import { MixingInputError } from '../console/mixingErrors'
import type { ConsoleKind } from '../types'

/**
 * The parameters a console has (address, description, type and range,
 * unit), those under a section only (`ch/01`, `ch/01/eq`, `fx`); the
 * connected console's when no kind is given. AI Mixing: osc_list_parameters, /osc-params.
 */
export function listParameters(
  section?: string,
  kind?: ConsoleKind,
): ParameterMetadata[] {
  const of = kind ?? getMixingStatus().console?.kind
  if (!of) throw new MixingInputError('Choose a console, or say which kind')
  const all = consoleParameters(of)
  if (!section) return all
  const prefix = `/${section.replace(/^\/+|\/+$/g, '')}`
  return all.filter(
    (p) => p.address === prefix || p.address.startsWith(`${prefix}/`),
  )
}
