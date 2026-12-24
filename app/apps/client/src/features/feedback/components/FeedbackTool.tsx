import { useEffect, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { CapturingOverlay } from './CapturingOverlay'
import { FeedbackDialog } from './FeedbackDialog'
import { RoamingBar } from './RoamingBar'
import { captureScreenshot } from '../capture/captureScreenshot'
import { getSavedEmail } from '../services/savedEmail'
import type { Annotation, FeedbackValues } from '../types'
import { captureDisplay } from '../utils/captureDisplay'

const logger = createLogger('feedback')

type Step = 'capturing' | 'roaming' | 'editing'

interface FeedbackToolProps {
  onClose: () => void
}

/** The picture of the app's page; null when it cannot be taken. */
async function takeScreenshot(): Promise<HTMLCanvasElement | null> {
  try {
    return await captureScreenshot()
  } catch (error) {
    // The feedback still goes out, just without a picture.
    logger.error('the picture could not be taken', error)
    return null
  }
}

/**
 * "Feedback": opening it takes a picture of the page, then shows one short
 * form: mark the picture up, say what is wrong or wanted. The picture can be
 * retaken on another page of the app or on any other screen or window,
 * without losing what was typed. Mount it only while open; unmounting resets
 * it all.
 */
export function FeedbackTool({ onClose }: FeedbackToolProps) {
  const [step, setStep] = useState<Step>('capturing')
  const [screenshot, setScreenshot] = useState<HTMLCanvasElement | null>(null)
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [captureError, setCaptureError] = useState(false)
  const [values, setValues] = useState<FeedbackValues>(() => ({
    notes: '',
    email: getSavedEmail(),
  }))

  const showNewScreenshot = (next: HTMLCanvasElement | null) => {
    setScreenshot(next)
    setAnnotations([])
    setStep('editing')
  }

  useEffect(() => {
    if (step !== 'capturing') return
    let isCancelled = false
    void takeScreenshot().then((next) => {
      if (!isCancelled) showNewScreenshot(next)
    })
    return () => {
      isCancelled = true
    }
  }, [step])

  const retake = () => {
    setCaptureError(false)
    setStep('roaming')
  }

  const handleCaptureDisplay = async () => {
    try {
      const next = await captureDisplay()
      if (next) showNewScreenshot(next)
    } catch (error) {
      logger.error('the other screen could not be captured', error)
      setCaptureError(true)
      setStep('editing')
    }
  }

  if (step === 'roaming') {
    return (
      <RoamingBar
        onTake={() => setStep('capturing')}
        onCaptureDisplay={handleCaptureDisplay}
        onCancel={() => setStep('editing')}
      />
    )
  }

  if (step === 'capturing') return <CapturingOverlay />

  return (
    <FeedbackDialog
      screenshot={screenshot}
      annotations={annotations}
      onAnnotationsChange={setAnnotations}
      values={values}
      onValuesChange={setValues}
      onRetake={retake}
      hasCaptureError={captureError}
      onClose={onClose}
    />
  )
}
