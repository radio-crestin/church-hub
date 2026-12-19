import { useCallback, useMemo, useRef, useState } from 'react'

import type {
  ContentType,
  ContentTypeConfig,
  NextSlideSectionConfig,
  ScreenGlobalSettings,
  ScreenWithConfigs,
} from '../../../types'

export type SelectedElement =
  | { type: 'mainText' }
  | { type: 'contentText' }
  | { type: 'referenceText' }
  | { type: 'songKey' }
  | { type: 'amen' }
  | { type: 'songTitle' }
  | { type: 'personLabel' }
  | { type: 'clock' }
  | { type: 'nextSlide' }
  | null

export interface PreviewTexts {
  main?: string
  reference?: string
  person?: string
}

export type PreviewTextKey = keyof PreviewTexts

type PreviewTextsMap = Record<ContentType, PreviewTexts>

const createEmptyPreviewTexts = (): PreviewTextsMap => ({
  song: {},
  song_first_slide: {},
  song_last_slide: {},
  bible: {},
  bible_passage: {},
  announcement: {},
  versete_tineri: {},
  empty: {},
  screen_share: {},
  deck_slide: {},
})

interface EditorState {
  /** The screen with the template being edited, unsaved changes included. */
  screen: ScreenWithConfigs | null
  selectedContentType: ContentType
  selectedElement: SelectedElement
  zoom: number
  isDirty: boolean
  previewTexts: PreviewTextsMap
}

interface EditorActions {
  setScreen: (screen: ScreenWithConfigs) => void
  setScreenExternal: (screen: ScreenWithConfigs) => void
  setSelectedContentType: (contentType: ContentType) => void
  setSelectedElement: (element: SelectedElement) => void
  setZoom: (zoom: number) => void
  updateContentConfig: (
    contentType: ContentType,
    config: ContentTypeConfig,
  ) => void
  updateNextSlideConfig: (config: Partial<NextSlideSectionConfig>) => void
  updateGlobalSettings: (settings: ScreenGlobalSettings) => void
  /** A change across the whole theme (the Design panel). */
  updateScreen: (
    update: (screen: ScreenWithConfigs) => ScreenWithConfigs,
  ) => void
  updateScreenDimensions: (width: number, height: number) => void
  clearSelection: () => void
  markClean: () => void
  setPreviewText: (
    contentType: ContentType,
    key: keyof PreviewTexts,
    text: string,
  ) => void
  resetPreviewTexts: (contentType: ContentType) => void
}

export function useEditorState(): [EditorState, EditorActions] {
  const [screen, setScreenState] = useState<ScreenWithConfigs | null>(null)
  const [selectedContentType, setSelectedContentType] =
    useState<ContentType>('song')
  const [selectedElement, setSelectedElement] = useState<SelectedElement>(null)
  const [zoom, setZoom] = useState(1)
  const [isDirty, setIsDirty] = useState(false)
  const isDirtyRef = useRef(isDirty)
  isDirtyRef.current = isDirty
  const [previewTexts, setPreviewTexts] = useState<PreviewTextsMap>(
    createEmptyPreviewTexts,
  )

  const setScreen = useCallback((newScreen: ScreenWithConfigs) => {
    setScreenState(newScreen)
    setIsDirty(false)
  }, [])

  // A change made outside the editor (a save elsewhere, a screen switch such
  // as Show chords), keeping isDirty: taken whole while nothing is unsaved;
  // over unsaved changes only the screen's own settings come in.
  const setScreenExternal = useCallback((newScreen: ScreenWithConfigs) => {
    setScreenState((prev) =>
      prev && isDirtyRef.current
        ? {
            ...newScreen,
            width: prev.width,
            height: prev.height,
            globalSettings: prev.globalSettings,
            contentConfigs: prev.contentConfigs,
            nextSlideConfig: prev.nextSlideConfig,
          }
        : newScreen,
    )
  }, [])

  const updateContentConfig = useCallback(
    (contentType: ContentType, config: ContentTypeConfig) => {
      setScreenState((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          contentConfigs: {
            ...prev.contentConfigs,
            [contentType]: config,
          },
        }
      })
      setIsDirty(true)
    },
    [],
  )

  const updateNextSlideConfig = useCallback(
    (config: Partial<NextSlideSectionConfig>) => {
      setScreenState((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          nextSlideConfig: {
            ...prev.nextSlideConfig,
            ...config,
          },
        }
      })
      setIsDirty(true)
    },
    [],
  )

  const updateGlobalSettings = useCallback((settings: ScreenGlobalSettings) => {
    setScreenState((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        globalSettings: settings,
      }
    })
    setIsDirty(true)
  }, [])

  const updateScreen = useCallback(
    (update: (screen: ScreenWithConfigs) => ScreenWithConfigs) => {
      setScreenState((prev) => (prev ? update(prev) : prev))
      setIsDirty(true)
    },
    [],
  )

  const updateScreenDimensions = useCallback(
    (width: number, height: number) => {
      setScreenState((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          width,
          height,
        }
      })
      setIsDirty(true)
    },
    [],
  )

  const clearSelection = useCallback(() => {
    setSelectedElement(null)
  }, [])

  const markClean = useCallback(() => {
    setIsDirty(false)
  }, [])

  const setPreviewText = useCallback(
    (contentType: ContentType, key: keyof PreviewTexts, text: string) => {
      setPreviewTexts((prev) => ({
        ...prev,
        [contentType]: {
          ...prev[contentType],
          [key]: text,
        },
      }))
    },
    [],
  )

  const resetPreviewTexts = useCallback((contentType: ContentType) => {
    setPreviewTexts((prev) => ({
      ...prev,
      [contentType]: {},
    }))
  }, [])

  const actions = useMemo(
    () => ({
      setScreen,
      setScreenExternal,
      setSelectedContentType,
      setSelectedElement,
      setZoom,
      updateContentConfig,
      updateNextSlideConfig,
      updateGlobalSettings,
      updateScreen,
      updateScreenDimensions,
      clearSelection,
      markClean,
      setPreviewText,
      resetPreviewTexts,
    }),
    [
      setScreen,
      setScreenExternal,
      setSelectedContentType,
      setSelectedElement,
      setZoom,
      updateContentConfig,
      updateNextSlideConfig,
      updateGlobalSettings,
      updateScreen,
      updateScreenDimensions,
      clearSelection,
      markClean,
      setPreviewText,
      resetPreviewTexts,
    ],
  )

  return [
    {
      screen,
      selectedContentType,
      selectedElement,
      zoom,
      isDirty,
      previewTexts,
    },
    actions,
  ]
}
