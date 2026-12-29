// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

import type { WingDefinition } from './wing-definitions.js'
import type { WingField } from './wing-field.js'
import { linear, logarithmic } from './wing-values.js'
import type { ParameterType } from '../../device/device-driver.js'

const NUMBERS: ReadonlySet<ParameterType['kind']> = new Set([
  'linf',
  'logf',
  'int',
])

function typeOf(
  { meta: { type }, names }: WingField,
  { kind, min = 0, max = 0, steps = 0, values }: WingDefinition,
): ParameterType | null {
  if (type.kind === 'enum') {
    // A colour is kept as its number and a switch is 0 or 1: neither is a list of the WING's.
    if (type.scnIndex || !values?.length) return null
    return { kind: 'enum', values: values.map((word) => names?.[word] ?? word) }
  }
  if (!NUMBERS.has(type.kind) || max === min) return null
  if (kind === 'integer') return { kind: 'int', min, max }
  if (steps < 2) return null
  if (kind === 'linear') return linear(min, max, steps)
  return kind === 'log' ? logarithmic(min, max, steps) : null
}

/**
 * Gives a parameter the range or the choices the connected WING says it has: the document gives some of them twice, not
 * alike (a gate's hold), and a newer firmware may have others.
 */
export function refineWingField(
  field: WingField,
  definition: WingDefinition,
): void {
  const type = typeOf(field, definition)
  if (!type) return
  field.meta.type = type
  field.isScaled = true
}
