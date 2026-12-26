import { useState } from 'react'

import { createLogger } from '~/utils/logger'
import { getSystemInfo } from '../services/getSystemInfo'
import { saveEmail } from '../services/savedEmail'
import { type FeedbackResult, submitFeedback } from '../services/submitFeedback'
import type { Annotation, FeedbackValues } from '../types'
import { getScreenshotNotes } from '../utils/getScreenshotNotes'
import { renderAnnotatedScreenshot } from '../utils/renderAnnotatedScreenshot'

const logger = createLogger('feedback')

/** More are only on the picture: the backend takes no longer list. */
const MAX_NOTES = 30

interface SubmitInput {
  values: FeedbackValues
  screenshot: HTMLCanvasElement | null
  annotations: Annotation[]
}

/**
 * Sends the feedback: the drawing and the notes are part of the picture, and
 * the notes also go as text, so they can be read and copied.
 */
export function useSubmitFeedback() {
  const [state, setState] = useState<'idle' | 'sending' | FeedbackResult>(
    'idle',
  )

  const submit = async ({ values, screenshot, annotations }: SubmitInput) => {
    setState('sending')
    saveEmail(values.email)
    try {
      setState(
        await submitFeedback({
          message: values.notes.trim(),
          pictureNotes: getScreenshotNotes(annotations)
            .slice(0, MAX_NOTES)
            .map(({ text }) => text),
          picture: screenshot
            ? await renderAnnotatedScreenshot(screenshot, annotations)
            : undefined,
          email: values.email.trim() || undefined,
          route: window.location.pathname,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          ...(await getSystemInfo()),
        }),
      )
    } catch (error) {
      logger.error('sending failed', error)
      setState('error')
    }
  }

  return { state, submit }
}
