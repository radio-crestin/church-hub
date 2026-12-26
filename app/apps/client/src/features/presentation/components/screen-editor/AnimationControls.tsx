import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label/Label'
import { Select } from '~/ui/select'
import { Slider } from '~/ui/slider/Slider'
import { animationOptions } from './animationOptions'
import type { AnimationConfig } from '../../types'
import { animationDurations } from '../../utils/animationDurations'
import { FACTORY_TRANSITIONS } from '../../utils/factoryTransitions'
import { withAnimationType } from '../../utils/withAnimationType'

/** The four transitions of an element, in the order they play. */
const ANIMATION_KEYS = [
  { key: 'animationIn', described: false, enters: true },
  { key: 'slideTransitionOut', described: true, enters: false },
  { key: 'slideTransitionIn', described: true, enters: true },
  { key: 'animationOut', described: false, enters: false },
] as const

export type AnimationKey = (typeof ANIMATION_KEYS)[number]['key']

interface AnimationControlsProps {
  config: Partial<Record<AnimationKey, AnimationConfig>>
  /** Only how the element comes in: it leaves with another one */
  entriesOnly?: boolean
  onChange: (key: AnimationKey, animation: AnimationConfig) => void
}

/**
 * How an element appears, changes between slides and leaves. An element
 * saved without a transition shows the factory one, as the screen plays it.
 */
export function AnimationControls({
  config,
  entriesOnly = false,
  onChange,
}: AnimationControlsProps) {
  const keys = entriesOnly
    ? ANIMATION_KEYS.filter(({ enters }) => enters)
    : ANIMATION_KEYS
  const { t } = useTranslation('presentation')
  const entries = animationOptions(t, () => true)
  const exits = animationOptions(t, ({ entersOnly }) => !entersOnly)

  return (
    <div className="space-y-4">
      {keys.map(({ key, described, enters }, index) => {
        const animation = config[key] ?? FACTORY_TRANSITIONS[key]
        const { min, max, step } = animationDurations(animation.type)
        return (
          <div
            key={key}
            className={index > 0 ? 'pt-3 border-t border-line' : ''}
          >
            <Label className="text-xs text-fg-label mb-1 block">
              {t(`screens.animation.${key}`)}
            </Label>
            {described && (
              <p className="text-xs text-fg-hint mb-2">
                {t(`screens.animation.${key}Description`)}
              </p>
            )}
            <Select
              value={animation.type}
              onChange={(value) =>
                value &&
                onChange(
                  key,
                  withAnimationType(animation, value, FACTORY_TRANSITIONS[key]),
                )
              }
              options={enters ? entries : exits}
              className="w-full mb-2"
            />
            <Label className="text-xs text-fg-label">
              {t(
                animation.type === 'typewriter'
                  ? 'screens.animation.typingMs'
                  : 'screens.animation.durationMs',
              )}
            </Label>
            <Slider
              value={[animation.duration]}
              onValueChange={([duration]) =>
                onChange(key, { ...animation, duration })
              }
              min={min}
              max={max}
              step={step}
            />
          </div>
        )
      })}
    </div>
  )
}
