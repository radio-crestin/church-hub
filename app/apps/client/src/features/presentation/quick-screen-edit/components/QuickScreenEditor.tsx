import { AlertCircle, Loader2, TriangleAlert } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useOBSScenes } from '~/features/livestream/hooks/useOBSScenes'
import { useSlideTemplate } from '~/features/slide-templates/hooks/useSlideTemplates'
import { applyTemplate } from '~/features/slide-templates/utils/applyTemplate'
import { templateDisplayName } from '~/features/slide-templates/utils/templateDisplayName'
import { createLogger } from '~/utils/logger'
import { FindShownSlide } from './FindShownSlide'
import { QuickScreenEditMessage } from './QuickScreenEditMessage'
import { ScreenEditor } from '../../components/screen-editor'
import { usePresentationState } from '../../hooks/usePresentationState'
import { useScreen } from '../../hooks/useScreen'
import { useScreens } from '../../hooks/useScreens'
import type { ContentType, ScreenWithConfigs } from '../../types'
import { useCanEditTheme } from '../hooks/useCanEditTheme'
import { useSaveEditedTheme } from '../hooks/useSaveEditedTheme'
import type { EditedSlide, QuickScreenEditRequest } from '../types'
import { sharedWith } from '../utils/sharedWith'
import { themeSourceOf } from '../utils/themeSourceOf'

const logger = createLogger('app:presentation:quick-edit')

interface QuickScreenEditorProps {
  request: QuickScreenEditRequest
  onDirtyChange: (isDirty: boolean) => void
  onClose: () => void
}

/**
 * The full screen editor on one slide of one screen: the theme and the slide
 * type the screen shows as it opens. It stays on them while the presentation
 * goes on behind it.
 */
export function QuickScreenEditor({
  request: { screenId, previewContent },
  onDirtyChange,
  onClose,
}: QuickScreenEditorProps) {
  const { t } = useTranslation('presentation')
  const [slide, setSlide] = useState<EditedSlide | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const { data: screen, isError: screenFailed } = useScreen(screenId)
  const { data: screens } = useScreens()
  const { data: presentationState } = usePresentationState()
  const { currentScene, isLoading: scenesLoading } = useOBSScenes()
  const canEditTheme = useCanEditTheme()
  const saveTheme = useSaveEditedTheme()

  const obsSceneName = currentScene?.obsSceneName
  const waitsForScene =
    scenesLoading && Object.keys(screen?.sceneTemplates ?? {}).length > 0
  const source =
    slide?.source ??
    (screen && presentationState && !waitsForScene
      ? themeSourceOf(
          screen,
          obsSceneName,
          previewContent ?? presentationState.temporaryContent,
        )
      : null)
  const templateId =
    source?.kind === 'own' ? screen?.templateId : source?.templateId
  // Saving a built-in theme moves the screen to its copy: the editor stays
  // while the copy loads, or it would start over.
  const { data: template, isError: templateFailed } = useSlideTemplate(
    templateId,
    { keepPrevious: slide !== null },
  )

  const isOwn = source?.kind === 'own'
  const drawn = useMemo(
    () =>
      screen && template && !isOwn ? applyTemplate(screen, template) : screen,
    [screen, template, isOwn],
  )

  const onFound = useCallback(
    (contentType: ContentType) => {
      if (source) setSlide({ contentType, source })
    },
    [source],
  )

  if (screenFailed || templateFailed) {
    return (
      <QuickScreenEditMessage onClose={onClose}>
        {t('quickScreenEdit.loadError')}
      </QuickScreenEditMessage>
    )
  }
  if (!screen || !drawn || !screens || !source || !template) {
    return <Loading />
  }
  if (!slide) {
    return (
      <>
        <Loading />
        <FindShownSlide
          screen={screen}
          obsSceneName={obsSceneName}
          previewContent={previewContent}
          onFound={onFound}
        />
      </>
    )
  }
  if (slide.contentType === 'deck_slide') {
    return (
      <QuickScreenEditMessage onClose={onClose}>
        {t('quickScreenEdit.deckSlide')}
      </QuickScreenEditMessage>
    )
  }
  if (!canEditTheme(source, template)) {
    return (
      <QuickScreenEditMessage onClose={onClose}>
        {t('quickScreenEdit.notAllowed')}
      </QuickScreenEditMessage>
    )
  }

  const save = async (edited: ScreenWithConfigs) => {
    setSaveFailed(false)
    try {
      const next = await saveTheme(edited, template, source)
      setSlide({ ...slide, source: next })
    } catch (error) {
      logger.error('Failed to save the screen:', error)
      setSaveFailed(true)
      throw error // the editor keeps the changes as unsaved
    }
  }

  const others = sharedWith(template, screen, screens, source)
  return (
    <ScreenEditor
      screen={drawn}
      title={screen.name}
      subtitle={`${templateDisplayName(template, t)} · ${t(`screens.contentTypes.${slide.contentType}`)}`}
      initialContentType={slide.contentType}
      onlyThisSlide
      previewOnScreenId={isOwn && template.bundledKey ? screen.id : undefined}
      notice={
        <>
          {saveFailed && (
            <p
              role="alert"
              data-testid="quick-screen-edit-error"
              className="flex items-start gap-2 border-b border-line bg-danger-tint px-3 py-2 text-sm text-danger sm:px-4"
            >
              <AlertCircle
                size={16}
                strokeWidth={1.5}
                className="mt-0.5 shrink-0"
              />
              {t('quickScreenEdit.saveError')}
            </p>
          )}
          {others.length > 0 && (
            <p
              data-testid="quick-screen-edit-shared"
              className="flex items-start gap-2 border-b border-warning/40 bg-warning-tint px-3 py-2 text-sm text-fg sm:px-4"
            >
              <TriangleAlert
                size={16}
                strokeWidth={1.5}
                className="mt-0.5 shrink-0 text-warning"
              />
              {t('quickScreenEdit.shared', { names: others.join(', ') })}
            </p>
          )}
        </>
      }
      onDirtyChange={onDirtyChange}
      onSave={save}
      onClose={onClose}
    />
  )
}

function Loading() {
  return (
    <div className="flex h-full items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-fg-hint" />
    </div>
  )
}
