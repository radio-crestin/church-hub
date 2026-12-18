import {
  describeAddress,
  formatValue,
  type SceneSchema,
} from '@church-hub/mixer-osc'

/** A .scn token in words, with its unit: "-18 dB", "3.5 kHz", "ON". */
export function displayValue(
  token: string | null,
  address: string,
  schema: SceneSchema,
): string {
  return formatValue(token, describeAddress(address, schema).unit)
}
