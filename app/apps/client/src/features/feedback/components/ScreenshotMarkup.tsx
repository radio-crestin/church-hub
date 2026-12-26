import { Camera } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { SwitchRow } from '~/ui/switch/SwitchRow'
import { MarkupToolbar } from './MarkupToolbar'
import { ScreenshotAnnotator } from './ScreenshotAnnotator'
import type { Annotation, AnnotationTool } from '../types'
import { DEFAULT_MARKUP_COLOR } from '../utils/markupColors'

interface ScreenshotMarkupProps {
  /** Null when no screenshot could be taken. */
  screenshot: HTMLCanvasElement | null
  annotations: Annotation[]
  onAnnotationsChange: (annotations: Annotation[]) => void
  isIncluded: boolean
  onIncludedChange: (isIncluded: boolean) => void
  onRetake: () => void
  hasCaptureError: boolean
}

/**
 * The screenshot, on top of the request form, with an iPad-style markup bar: pen,
 * highlighter, shapes, text notes and colours (all optional). It can be
 * retaken or left out.
 */
export function ScreenshotMarkup({
  screenshot,
  annotations,
  onAnnotationsChange,
  isIncluded,
  onIncludedChange,
  onRetake,
  hasCaptureError,
}: ScreenshotMarkupProps) {
  const { t } = useTranslation()
  const [tool, setTool] = useState<AnnotationTool>('pen')
  const [color, setColor] = useState(DEFAULT_MARKUP_COLOR)
  const isShown = screenshot !== null && isIncluded

  const retakeButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-testid="feedback-retake"
      onClick={onRetake}
      className="-mr-3"
    >
      <Camera strokeWidth={1.5} size={16} />
      {t('common:feedback.retake')}
    </Button>
  )

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-fg">
          {t('common:feedback.stepShowTitle')}
        </h3>
        {isShown && retakeButton}
      </div>

      {isShown ? (
        <>
          <MarkupToolbar
            tool={tool}
            onToolChange={setTool}
            color={color}
            onColorChange={setColor}
            canUndo={annotations.length > 0}
            onUndo={() => onAnnotationsChange(annotations.slice(0, -1))}
          />
          {tool === 'note' && (
            <p
              data-testid="feedback-tool-hint"
              className="text-center text-sm text-fg-label"
            >
              {t('common:feedback.noteHint')}
            </p>
          )}
          <ScreenshotAnnotator
            screenshot={screenshot}
            annotations={annotations}
            onAnnotationsChange={onAnnotationsChange}
            tool={tool}
            color={color}
          />
        </>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-line p-4 text-sm text-fg-label">
          <span data-testid="feedback-no-screenshot">
            {t(
              screenshot
                ? 'common:feedback.screenshotOff'
                : 'common:feedback.noScreenshot',
            )}
          </span>
          {retakeButton}
        </div>
      )}

      {screenshot && (
        <SwitchRow
          label={t('common:feedback.includeScreenshot')}
          checked={isIncluded}
          onCheckedChange={onIncludedChange}
          testId="feedback-include-screenshot"
        />
      )}
      {hasCaptureError && (
        <p role="alert" className="text-sm text-danger">
          {t('common:feedback.captureError')}
        </p>
      )}
    </div>
  )
}
