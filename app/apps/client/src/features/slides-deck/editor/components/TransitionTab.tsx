import { useTranslation } from 'react-i18next'

import { Select } from '~/ui/select'
import { NumberField } from './NumberField'
import { PanelField } from './PanelField'
import {
  DECK_DIRECTIONS,
  DECK_TRANSITION_EFFECTS,
  type DeckSlide,
  type DeckTransition,
} from '../../types'
import {
  TRANSITION_DEFAULT_DIRECTIONS,
  transitionDirection,
} from '../../utils/transitionDirection'
import type { DeckAction } from '../types'

interface TransitionTabProps {
  slide: DeckSlide
  change: (action: DeckAction, merge?: string) => void
}

/** How the slide comes in, and how long it stays when the presentation runs by itself. */
export function TransitionTab({ slide, change }: TransitionTabProps) {
  const { t } = useTranslation('schedules')
  const transition: DeckTransition = slide.transition ?? {
    effect: 'none',
    durationMs: 700,
  }
  const set = (patch: Partial<DeckSlide>, merge?: string) =>
    change({ type: 'slide/update', slideId: slide.id, patch }, merge)
  const setTransition = (patch: Partial<DeckTransition>, merge?: string) =>
    set({ transition: { ...transition, ...patch } }, merge)
  const direction = transitionDirection(transition.effect, transition.direction)
  const hasDirection = transition.effect in TRANSITION_DEFAULT_DIRECTIONS

  return (
    <div className="space-y-3">
      <PanelField label={t('deckEditor.transition.effect')}>
        <Select
          size="sm"
          testId="deck-editor-transition-effect"
          value={transition.effect}
          onChange={(effect) =>
            setTransition({
              effect,
              // A side of its own from the start: what it plays is what shows.
              direction: transitionDirection(effect, direction),
            })
          }
          options={DECK_TRANSITION_EFFECTS.map((effect) => ({
            value: effect,
            label: t(`deckEditor.transition.effects.${effect}`),
          }))}
        />
      </PanelField>
      {hasDirection && (
        <PanelField label={t('deckEditor.direction')}>
          <Select
            size="sm"
            testId="deck-editor-transition-direction"
            value={direction}
            onChange={(direction) => setTransition({ direction })}
            options={DECK_DIRECTIONS.map((direction) => ({
              value: direction,
              label: t(`deckEditor.directions.${direction}`),
            }))}
          />
        </PanelField>
      )}
      {transition.effect !== 'none' && (
        <NumberField
          label={t('deckEditor.seconds')}
          value={transition.durationMs / 1000}
          min={0}
          max={60}
          step={0.1}
          onChange={(seconds) =>
            setTransition(
              { durationMs: Math.round(seconds * 1000) },
              `transition:${slide.id}`,
            )
          }
        />
      )}
      <label className="flex items-center gap-2 text-sm text-fg-body">
        <input
          type="checkbox"
          data-testid="deck-editor-advance-after"
          checked={slide.advanceAfterMs != null}
          onChange={(e) =>
            set({ advanceAfterMs: e.target.checked ? 5000 : undefined })
          }
        />
        {t('deckEditor.transition.advanceAfter')}
      </label>
      {slide.advanceAfterMs != null && (
        <NumberField
          label={t('deckEditor.seconds')}
          value={slide.advanceAfterMs / 1000}
          min={0}
          step={0.5}
          onChange={(seconds) =>
            set(
              { advanceAfterMs: Math.round(seconds * 1000) },
              `advance:${slide.id}`,
            )
          }
        />
      )}
    </div>
  )
}
