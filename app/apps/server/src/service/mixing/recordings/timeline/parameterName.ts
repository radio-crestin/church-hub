import {
  describeAddress,
  type SceneSchema,
  unquote,
} from '@church-hub/mixer-osc'

const SECTION_PREFIX: Record<string, string> = {
  gate: 'Gate',
  dynamics: 'Comp',
  eq: 'EQ',
  insert: 'Insert',
}

/** The strip's name on the console, from its config node. */
function stripName(scene: Map<string, string[]>, strip: string): string {
  const token = scene.get(`/${strip}/config`)?.[0]
  return token?.startsWith('"') ? unquote(token) : ''
}

/** "Ch 3 (Kick) EQ Band 2 gain", "Bus 1 Fader", "Ch 5 (Vocal) Comp Threshold". */
export function parameterName(
  address: string,
  schema: SceneSchema,
  scene: Map<string, string[]> = new Map(),
): string {
  const info = describeAddress(address, schema)
  const name = stripName(scene, info.strip)
  const prefix = SECTION_PREFIX[info.category]
  const field =
    prefix && !info.fieldLabel.toLowerCase().startsWith(prefix.toLowerCase())
      ? `${prefix} ${info.fieldLabel}`
      : info.fieldLabel
  return `${info.stripLabel}${name ? ` (${name})` : ''} ${field}`
}
