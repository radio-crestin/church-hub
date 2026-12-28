import { RotateCcw, Save, X, ZoomIn, ZoomOut } from 'lucide-react'
import {
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { BackButton, Button } from '~/ui/button'
import { PHONE_BAR_WORD } from '~/ui/layout/phone-bar-label'
import { PhoneTopBarSlotContext } from '~/ui/layout/phone-top-bar'
import { PageHeader } from '~/ui/page'
import { DesignPanel } from './design/DesignPanel'
import { useEditorState } from './hooks/useEditorState'
import { useKeepPhotosLoaded } from './hooks/useKeepPhotosLoaded'
import { ScreenEditorCanvas } from './ScreenEditorCanvas'
import { ScreenEditorSidebar } from './ScreenEditorSidebar'
import { SlideTypeStrip } from './SlideTypeStrip'
import { toTemplateDesign } from './toTemplateDesign'
import { useWebSocket } from '../../hooks'
import type {
  Constraints,
  ContentType,
  ScreenWithConfigs,
  SizeWithUnits,
} from '../../types'

interface ScreenEditorProps {
  /**
   * The screen drawing the template being edited, kept current: a save made
   * elsewhere while editing arrives through it.
   */
  screen: ScreenWithConfigs
  /** The template's name, shown as the title. */
  title: string
  /** Under the title: what of it is edited. */
  subtitle?: string
  /**
   * The page it was opened from, which the back button returns to; without
   * it (in a modal), an X closes it.
   */
  backTo?: string
  /** The slide shown first (the song by default). */
  initialContentType?: ContentType
  /** Only the slide shown first: no other slide type, nothing they share. */
  onlyThisSlide?: boolean
  /**
   * Only this screen shows the unsaved design, not every screen on the
   * template: for a built-in one, which saving copies for this screen.
   */
  previewOnScreenId?: number
  /** Between the toolbar and the slide. */
  notice?: ReactNode
  onDirtyChange?: (isDirty: boolean) => void
  onSave: (screen: ScreenWithConfigs) => Promise<void>
  onClose: () => void
}

/**
 * Edits a slide template: one layout per slide type, the clock and the
 * next-slide strip. Every screen drawing with the template shows the unsaved
 * design live, and goes back to the saved one when editing is left unsaved.
 */
export function ScreenEditor({
  screen,
  title,
  subtitle,
  backTo,
  initialContentType,
  onlyThisSlide = false,
  previewOnScreenId,
  notice,
  onDirtyChange,
  onSave,
  onClose,
}: ScreenEditorProps) {
  const [state, actions] = useEditorState()
  const { t } = useTranslation('presentation')
  const { send } = useWebSocket()
  const lastEmitRef = useRef<number>(0)
  const savingRef = useRef(false)
  const [isSaved, setIsSaved] = useState(false)
  // The right pane: the whole theme's design, or the chosen slide's own.
  const [pane, setPane] = useState<'design' | 'slide'>('slide')
  const isPhone = useContext(PhoneTopBarSlotContext) !== undefined
  const isPhonePage = isPhone && backTo !== undefined

  // Initialize editor with screen data (only on mount)
  useEffectOnChange(() => {
    actions.setScreen(screen)
    if (initialContentType) actions.setSelectedContentType(initialContentType)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // One slide alone: no other slide's photo to have ready.
  useKeepPhotosLoaded(onlyThisSlide ? null : state.screen)

  // A save made elsewhere while editing (keeps this editor's unsaved state flag)
  const firstScreenRef = useRef(screen)
  useEffect(() => {
    if (screen === firstScreenRef.current || savingRef.current) return
    actions.setScreenExternal(screen)
  }, [screen, actions])

  const templateId = screen.templateId
  const sendPreview = useCallback(
    (design: ReturnType<typeof toTemplateDesign> | null) =>
      send({
        type: 'slide_template_preview',
        payload: { templateId, screenId: previewOnScreenId, design },
      }),
    [send, templateId, previewOnScreenId],
  )

  useEffect(() => {
    onDirtyChange?.(state.isDirty)
  }, [state.isDirty, onDirtyChange])

  // Left unsaved, whichever way: screens showing the unsaved design go back
  // to the saved one.
  const leaveRef = useRef<() => void>(() => {})
  leaveRef.current = () => {
    if (state.isDirty) sendPreview(null)
  }
  useEffect(() => () => leaveRef.current(), [])

  // Emit the unsaved design (debounced to avoid flooding)
  useEffect(() => {
    if (!state.screen || !state.isDirty) return
    const design = toTemplateDesign(state.screen)
    const emitUpdate = () => {
      sendPreview(design)
      lastEmitRef.current = Date.now()
    }
    const timeSinceLastEmit = Date.now() - lastEmitRef.current
    if (timeSinceLastEmit < 100) {
      const timeoutId = setTimeout(emitUpdate, 100 - timeSinceLastEmit)
      return () => clearTimeout(timeoutId)
    }
    emitUpdate()
  }, [state.screen, state.isDirty, sendPreview])

  const handleZoomIn = useCallback(() => {
    actions.setZoom(Math.min(state.zoom + 0.25, 2))
  }, [state.zoom, actions])

  const handleZoomOut = useCallback(() => {
    actions.setZoom(Math.max(state.zoom - 0.25, 0.5))
  }, [state.zoom, actions])

  const handleResetZoom = useCallback(() => {
    actions.setZoom(1)
  }, [actions])

  const handleSave = useCallback(async () => {
    if (!state.screen) return
    savingRef.current = true
    try {
      await onSave(state.screen)
      actions.markClean()
      setIsSaved(true)
    } finally {
      savingRef.current = false
    }
  }, [state.screen, onSave, actions])

  const handleUpdateElement = useCallback(
    (
      elementType: string,
      updates: { constraints?: Constraints; size?: SizeWithUnits },
    ) => {
      if (!state.screen) return

      const config = state.screen.contentConfigs[state.selectedContentType]
      // A deck slide has no layout to edit.
      if (!config) return
      const newConfig = { ...config }

      // Update the specific element with constraints and size
      if (elementType === 'mainText' && 'mainText' in newConfig) {
        newConfig.mainText = {
          ...newConfig.mainText,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (elementType === 'contentText' && 'contentText' in newConfig) {
        newConfig.contentText = {
          ...newConfig.contentText,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (
        elementType === 'referenceText' &&
        'referenceText' in newConfig
      ) {
        newConfig.referenceText = {
          ...newConfig.referenceText,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (
        elementType === 'songKey' &&
        'songKey' in newConfig &&
        newConfig.songKey
      ) {
        newConfig.songKey = {
          ...newConfig.songKey,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (
        elementType === 'amen' &&
        'amen' in newConfig &&
        newConfig.amen
      ) {
        newConfig.amen = {
          ...newConfig.amen,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (
        elementType === 'songTitle' &&
        'songTitle' in newConfig &&
        newConfig.songTitle
      ) {
        newConfig.songTitle = {
          ...newConfig.songTitle,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (elementType === 'personLabel' && 'personLabel' in newConfig) {
        newConfig.personLabel = {
          ...newConfig.personLabel,
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        }
      } else if (
        elementType === 'clock' &&
        state.screen.globalSettings.clockConfig
      ) {
        // Clock uses global settings, not content config
        actions.updateGlobalSettings({
          ...state.screen.globalSettings,
          clockConfig: {
            ...state.screen.globalSettings.clockConfig,
            ...(updates.constraints && { constraints: updates.constraints }),
            ...(updates.size && { size: updates.size }),
          },
        })
        return
      } else if (elementType === 'nextSlide' && state.screen.nextSlideConfig) {
        // Pass only the changed fields - updateNextSlideConfig will merge with previous state
        actions.updateNextSlideConfig({
          ...(updates.constraints && { constraints: updates.constraints }),
          ...(updates.size && { size: updates.size }),
        })
        return
      }

      actions.updateContentConfig(
        state.selectedContentType,
        newConfig as typeof config,
      )
    },
    [state.screen, state.selectedContentType, actions],
  )

  if (!state.screen) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-fg-hint">{t('screens.editor.loading')}</div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-app">
      {/* Toolbar: name, zoom and save. As a page on a phone, name and save
          are its top bar (pinch zoom does the rest) */}
      {isPhonePage && (
        <PageHeader
          back={
            <BackButton
              destination={backTo}
              onClick={onClose}
              testId="screen-editor-close"
            />
          }
          title={title}
          meta={subtitle}
          actions={
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={!state.isDirty}
              data-testid="screen-editor-save"
            >
              <span className={PHONE_BAR_WORD}>{t('screens.editor.save')}</span>
            </Button>
          }
        />
      )}
      {!isPhonePage && (
        <div className="touch-targets flex flex-wrap items-center gap-x-4 gap-y-2 px-3 sm:px-4 py-2 sm:py-3 border-b border-line bg-panel">
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-none">
            {backTo !== undefined && (
              <BackButton
                destination={backTo}
                onClick={onClose}
                testId="screen-editor-close"
              />
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-fg truncate">
                {title}
              </h2>
              {subtitle && (
                <p
                  data-testid="screen-editor-subtitle"
                  className="truncate text-xs text-fg-hint"
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 order-last sm:order-none w-full sm:w-auto sm:ml-auto">
            {/* Zoom controls: pinch zoom does it on a phone */}
            <div className="hidden sm:flex items-center gap-1 border-l border-line pl-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleZoomOut}
                disabled={state.zoom <= 0.5}
                aria-label={t('screens.editor.zoomOut')}
              >
                <ZoomOut size={16} strokeWidth={1.5} />
              </Button>
              <span className="text-xs text-fg-hint w-12 text-center tabular-nums">
                {Math.round(state.zoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleZoomIn}
                disabled={state.zoom >= 2}
                aria-label={t('screens.editor.zoomIn')}
              >
                <ZoomIn size={16} strokeWidth={1.5} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleResetZoom}
                aria-label={t('screens.editor.resetZoom')}
              >
                <RotateCcw size={16} strokeWidth={1.5} />
              </Button>
            </div>
          </div>

          {/* Save */}
          <div className="flex items-center gap-2 sm:border-l border-line sm:pl-4">
            {state.isDirty && (
              <span
                data-testid="screen-editor-unsaved"
                className="hidden md:inline text-xs text-warning whitespace-nowrap"
              >
                {t('screens.editor.unsavedChanges')}
              </span>
            )}
            {/* In a modal: a toast would be under it */}
            {backTo === undefined && (
              <span
                role="status"
                data-testid="screen-editor-saved"
                className="text-xs text-fg-hint"
              >
                {isSaved && !state.isDirty && t('quickScreenEdit.saved')}
              </span>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={handleSave}
              disabled={!state.isDirty}
              data-testid="screen-editor-save"
            >
              <Save size={16} strokeWidth={1.5} className="mr-2" />
              {t('screens.editor.save')}
            </Button>
            {backTo === undefined && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label={t('common:buttons.close')}
                data-testid="screen-editor-close"
              >
                <X size={16} strokeWidth={1.5} />
              </Button>
            )}
          </div>
        </div>
      )}

      {notice}

      {/* Main content: stacked on mobile (canvas on top, controls below),
          side-by-side from md up */}
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden min-h-0">
        {/* Every slide type as a slide, like PowerPoint's slide list */}
        {!onlyThisSlide && (
          <SlideTypeStrip
            screen={state.screen}
            selected={state.selectedContentType}
            onSelect={(contentType) => {
              actions.setSelectedContentType(contentType)
              actions.clearSelection()
            }}
          />
        )}

        {/* Canvas area */}
        <ScreenEditorCanvas
          screen={state.screen}
          contentType={state.selectedContentType}
          selectedElement={state.selectedElement}
          zoom={state.zoom}
          previewTexts={state.previewTexts[state.selectedContentType]}
          onSelectElement={(element) => {
            actions.setSelectedElement(element)
            if (element) setPane('slide')
          }}
          onUpdateElement={handleUpdateElement}
        />

        {/* Right pane: the theme's design, or this slide's settings */}
        <div className="w-full flex-1 min-h-0 md:flex-none md:w-96 md:flex-shrink-0 bg-panel border-t md:border-t-0 md:border-l border-line overflow-y-auto">
          {!onlyThisSlide && (
            <div
              role="tablist"
              className="sticky top-0 z-10 flex gap-1 border-b border-line bg-panel p-2"
            >
              {(['design', 'slide'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={pane === value}
                  data-testid={`screen-editor-tab-${value}`}
                  onClick={() => setPane(value)}
                  className={`flex-1 h-8 rounded-lg text-sm font-medium transition-colors ${
                    pane === value
                      ? 'bg-selected text-fg'
                      : 'text-fg-label hover:bg-hover hover:text-fg'
                  }`}
                >
                  {t(`templates.editor.${value}`)}
                </button>
              ))}
            </div>
          )}
          {pane === 'design' ? (
            <DesignPanel
              screen={state.screen}
              onChange={actions.updateScreen}
            />
          ) : (
            <ScreenEditorSidebar
              screen={state.screen}
              contentType={state.selectedContentType}
              onlyThisSlide={onlyThisSlide}
              selectedElement={state.selectedElement}
              previewTexts={state.previewTexts[state.selectedContentType]}
              onSetPreviewText={(key, text) =>
                actions.setPreviewText(state.selectedContentType, key, text)
              }
              onResetPreviewTexts={() =>
                actions.resetPreviewTexts(state.selectedContentType)
              }
              onSelectElement={actions.setSelectedElement}
              onUpdateContentConfig={actions.updateContentConfig}
              onUpdateNextSlideConfig={actions.updateNextSlideConfig}
              onUpdateGlobalSettings={actions.updateGlobalSettings}
              onUpdateScreenDimensions={actions.updateScreenDimensions}
            />
          )}
        </div>
      </div>
    </div>
  )
}
