import type { ContentType, TemporaryContent } from '../types'

export interface QuickScreenEditRequest {
  screenId: number
  /** What the preview shows instead of the live content (a staged slide). */
  previewContent: TemporaryContent | null
}

/** Where the theme a screen draws the slide with comes from. */
export type ThemeSource =
  | { kind: 'own' }
  | { kind: 'scene'; templateId: number; obsSceneName: string }
  | { kind: 'content'; templateId: number; content: TemporaryContent }

/** The slide being edited, as it was when the editor opened. */
export interface EditedSlide {
  contentType: ContentType
  source: ThemeSource
}
