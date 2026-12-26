import { RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useDebouncedValue } from '~/hooks/useDebouncedValue'
import type { ThemeDesign } from './themeDesign'
import type { ScreenWithConfigs } from '../../../types'
import { TextMotionContext } from '../../rendering/TextMotionContext'
import { ScreenPreview } from '../../ScreenPreview'
import { sampleContent, sampleContentData } from '../sampleContent'

/** A drag along the duration plays once it rests, not on every step. */
const REST_MS = 200

interface TransitionPreviewProps {
  screen: ScreenWithConfigs
  design: Pick<ThemeDesign, 'transition' | 'transitionMs'>
}

/**
 * The theme's song slide, coming in again each time its transition changes or
 * the picture is clicked: a name alone doesn't show what a transition does.
 */
export function TransitionPreview({ screen, design }: TransitionPreviewProps) {
  const { t } = useTranslation('presentation')
  const [replays, setReplays] = useState(0)
  const { debouncedValue: chosen } = useDebouncedValue(
    `${design.transition}-${design.transitionMs}`,
    REST_MS,
  )
  const slide = useMemo(() => sampleContentData('song', sampleContent(t)), [t])

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setReplays((count) => count + 1)}
        aria-label={t('templates.design.playTransition')}
        data-testid="theme-design-transition-preview"
        className="relative block w-full overflow-hidden rounded-lg border border-line bg-slide"
        style={{ aspectRatio: `${screen.width} / ${screen.height}` }}
      >
        <TextMotionContext value>
          <ScreenPreview
            screen={screen}
            contentType="song"
            contentData={slide}
            contentKey={`${chosen}-${replays}`}
            playVideo={false}
          />
        </TextMotionContext>
      </button>
      <p className="flex items-center gap-1.5 text-xs text-fg-hint">
        <RotateCcw size={12} strokeWidth={1.5} aria-hidden />
        {t('templates.design.playTransitionHint')}
      </p>
    </div>
  )
}
