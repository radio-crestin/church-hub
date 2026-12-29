import {
  ABSENT_TOKEN,
  formatValue,
  getSceneSchema,
  parseScene,
} from '@church-hub/mixer-osc'

import type { MixerFamily } from '../family/mixerFamily'

export interface StripField {
  value: string | number
  /** Readable: "120 Hz", "-3 dB". */
  display: string
}

/** A strip's scene lines as its fields, by their path under the strip ("eq/2/g"), each with its readable value. */
export function stripFields(
  lines: string[],
  kind: MixerFamily,
  prefix: string,
): Map<string, StripField> {
  const schema = getSceneSchema(kind)
  const fields = new Map<string, StripField>()
  for (const [node, values] of parseScene(lines)) {
    values.forEach((token, index) => {
      if (token === ABSENT_TOKEN) return
      const address = schema.fieldAddress(node, index, values.length)
      const unit = schema.meta(address)?.unit
      fields.set(address.slice(prefix.length), {
        value: token,
        display: formatValue(token, unit),
      })
    })
  }
  return fields
}
