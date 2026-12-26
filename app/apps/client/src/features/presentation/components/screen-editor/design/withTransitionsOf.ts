import type { TextElementConfig } from '../../../types'

const TRANSITIONS = [
  'animationIn',
  'animationOut',
  'slideTransitionIn',
  'slideTransitionOut',
] as const

const types = ({ slideTransitionIn }: TextElementConfig) =>
  slideTransitionIn?.type === 'typewriter'

/**
 * An element that comes and goes as `before` did; one that has started or
 * stopped typing since keeps what it does now.
 */
export function withTransitionsOf(
  config: TextElementConfig,
  before: TextElementConfig | undefined,
): TextElementConfig {
  if (!before || types(config) !== types(before)) return config
  const transitions = TRANSITIONS.map((name) => [name, before[name]])
  return { ...config, ...Object.fromEntries(transitions) }
}
