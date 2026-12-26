import { Eye, EyeOff, Play, Plus, Square, Trash2, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { HeldBackHint } from '~/features/automations/components/HeldBackHint'
import {
  contentSceneKey,
  STREAM_START_SCENE,
  STREAM_STOP_SCENE,
} from '~/features/automations/constants'
import { ShortcutRecorder } from '~/features/keyboard-shortcuts'
import { Button } from '~/ui/button'
import { Select } from '~/ui/select'
import { CONTENT_TYPES, type ContentType } from '../../constants/content-types'
import type { YouTubeConfigUpdate } from '../../service'
import type { OBSScene, YouTubeConfig } from '../../types'
import { validateShortcut } from '../../utils/shortcutValidation'

interface SceneSettingsFormProps {
  scene: OBSScene
  allScenes: OBSScene[]
  youtubeConfig?: YouTubeConfig
  onUpdateYouTubeConfig?: (config: YouTubeConfigUpdate) => void
  onCancel: () => void
  onSave: (data: {
    displayName: string
    isVisible: boolean
    shortcuts: string[]
    contentTypes: ContentType[]
  }) => void
  onDelete?: () => Promise<void>
  isDeleting?: boolean
}

/** One scene's name, visibility, shortcuts and content types (its sound is in Mixing). */
export function SceneSettingsForm({
  scene,
  allScenes,
  youtubeConfig,
  onUpdateYouTubeConfig,
  onCancel,
  onSave,
  onDelete,
  isDeleting,
}: SceneSettingsFormProps) {
  const { t } = useTranslation('livestream')
  const [displayName, setDisplayName] = useState(scene.displayName)
  const [isVisible, setIsVisible] = useState(scene.isVisible)
  const [shortcuts, setShortcuts] = useState<string[]>(scene.shortcuts || [])
  const [contentTypes, setContentTypes] = useState<ContentType[]>(
    scene.contentTypes || [],
  )
  const [errors, setErrors] = useState<Record<number, string>>({})

  const handleAddShortcut = useCallback(() => {
    setShortcuts((prev) => [...prev, ''])
  }, [])

  const handleRemoveShortcut = useCallback((index: number) => {
    setShortcuts((prev) => prev.filter((_, i) => i !== index))
    setErrors((prev) => {
      const newErrors = { ...prev }
      delete newErrors[index]
      return newErrors
    })
  }, [])

  const handleUpdateShortcut = useCallback(
    (index: number, value: string) => {
      const newShortcuts = [...shortcuts]
      newShortcuts[index] = value
      setShortcuts(newShortcuts)

      const conflict = validateShortcut(value, scene.id, allScenes)
      if (conflict) {
        setErrors((prev) => ({
          ...prev,
          [index]: t('scenes.shortcutConflict', {
            scene: conflict.conflictingSceneName,
          }),
        }))
      } else {
        setErrors((prev) => {
          const newErrors = { ...prev }
          delete newErrors[index]
          return newErrors
        })
      }
    },
    [shortcuts, scene.id, allScenes, t],
  )

  const handleSave = useCallback(() => {
    const validShortcuts = shortcuts.filter((s) => s.length > 0)

    let hasConflicts = false
    for (const shortcut of validShortcuts) {
      const conflict = validateShortcut(shortcut, scene.id, allScenes)
      if (conflict) {
        hasConflicts = true
        break
      }
    }

    if (hasConflicts) return

    onSave({
      displayName: displayName.trim() || scene.obsSceneName,
      isVisible,
      shortcuts: validShortcuts,
      contentTypes,
    })
  }, [
    displayName,
    isVisible,
    shortcuts,
    contentTypes,
    scene,
    allScenes,
    onSave,
  ])

  const isStartScene = youtubeConfig?.startSceneName === scene.obsSceneName
  const isStopScene = youtubeConfig?.stopSceneName === scene.obsSceneName

  const handleToggleStartScene = useCallback(() => {
    if (!onUpdateYouTubeConfig) return
    if (isStartScene) {
      // Unselect start scene
      onUpdateYouTubeConfig({ startSceneName: null })
    } else {
      // Select as start scene and clear stop scene if this scene was stop
      onUpdateYouTubeConfig({
        startSceneName: scene.obsSceneName,
        ...(isStopScene && { stopSceneName: null }),
      })
    }
  }, [isStartScene, isStopScene, scene.obsSceneName, onUpdateYouTubeConfig])

  const handleToggleStopScene = useCallback(() => {
    if (!onUpdateYouTubeConfig) return
    if (isStopScene) {
      // Unselect stop scene
      onUpdateYouTubeConfig({ stopSceneName: null })
    } else {
      // Select as stop scene and clear start scene if this scene was start
      onUpdateYouTubeConfig({
        stopSceneName: scene.obsSceneName,
        ...(isStartScene && { startSceneName: null }),
      })
    }
  }, [isStartScene, isStopScene, scene.obsSceneName, onUpdateYouTubeConfig])

  const handleToggleContentType = useCallback((type: ContentType) => {
    setContentTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    )
  }, [])

  const hasErrors = Object.keys(errors).length > 0

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="space-y-6 rounded-xl border border-line bg-panel p-4 sm:p-6">
          <div>
            <label
              htmlFor="displayName"
              className="block text-sm font-medium text-fg mb-2"
            >
              {t('scenes.displayName')}
            </label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={scene.obsSceneName}
              className="w-full px-3 py-2 text-sm rounded-[10px] bg-field text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
            />
            {scene.displayName !== scene.obsSceneName && (
              <p className="mt-1 text-xs text-fg-hint">
                OBS: {scene.obsSceneName}
              </p>
            )}
          </div>

          <div>
            <button
              type="button"
              onClick={() => setIsVisible(!isVisible)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                isVisible
                  ? 'bg-selected text-fg'
                  : 'bg-field text-fg-label hover:bg-hover'
              }`}
            >
              {isVisible ? (
                <Eye size={16} strokeWidth={1.5} />
              ) : (
                <EyeOff size={16} strokeWidth={1.5} />
              )}
              <span className="text-sm font-medium">
                {isVisible ? t('scenes.visible') : t('scenes.hidden')}
              </span>
            </button>
          </div>

          {/* No keys to press on a touch screen */}
          <div className="touch:hidden">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-fg">
                {t('scenes.shortcuts')}
              </label>
            </div>

            {shortcuts.length === 0 ? (
              <p className="text-xs text-fg-hint mb-2">
                {t('scenes.noShortcuts')}
              </p>
            ) : (
              <div className="space-y-2 mb-2">
                {shortcuts.map((shortcut, index) => (
                  <div key={index}>
                    <ShortcutRecorder
                      value={shortcut}
                      onChange={(value) => handleUpdateShortcut(index, value)}
                      onRemove={() => handleRemoveShortcut(index)}
                      error={errors[index]}
                      namespace="livestream"
                      scopeKind="scene"
                    />
                    {errors[index] && (
                      <p className="mt-1 text-xs text-danger">
                        {errors[index]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleAddShortcut}
              className="flex items-center gap-2 text-sm font-medium text-focus hover:underline"
            >
              <Plus size={16} strokeWidth={1.5} />
              {t('scenes.addShortcut')}
            </button>
          </div>

          {youtubeConfig && onUpdateYouTubeConfig && (
            <div className="pt-4 border-t border-line">
              <h4 className="text-sm font-medium text-fg mb-3">
                {t('scenes.streamSceneSettings')}
              </h4>

              <button
                type="button"
                onClick={handleToggleStartScene}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 transition-colors mb-2 ${
                  isStartScene
                    ? 'bg-selected text-fg'
                    : 'bg-field text-fg-label hover:bg-hover'
                }`}
              >
                <Play size={16} strokeWidth={1.5} />
                <div className="flex-1 text-left">
                  <span className="text-sm font-medium block">
                    {t('scenes.useAsStartScene')}
                  </span>
                  <span className="text-xs text-fg-hint">
                    {t('scenes.useAsStartSceneDescription')}
                  </span>
                </div>
              </button>
              {isStartScene && (
                <HeldBackHint type="scenes" keys={[STREAM_START_SCENE]} />
              )}

              <button
                type="button"
                onClick={handleToggleStopScene}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 transition-colors ${
                  isStopScene
                    ? 'bg-selected text-fg'
                    : 'bg-field text-fg-label hover:bg-hover'
                }`}
              >
                <Square size={16} strokeWidth={1.5} />
                <div className="flex-1 text-left">
                  <span className="text-sm font-medium block">
                    {t('scenes.useAsStopScene')}
                  </span>
                  <span className="text-xs text-fg-hint">
                    {t('scenes.useAsStopSceneDescription')}
                  </span>
                </div>
              </button>
              {isStopScene && (
                <HeldBackHint type="scenes" keys={[STREAM_STOP_SCENE]} />
              )}
            </div>
          )}

          <div className="pt-4 border-t border-line">
            <h4 className="text-sm font-medium text-fg mb-2">
              {t('scenes.autoSceneSettings')}
            </h4>
            <p className="text-xs text-fg-hint mb-3">
              {t('scenes.autoSceneDescription')}
            </p>
            <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-[10px] bg-field">
              {contentTypes.map((value) => {
                const contentType = CONTENT_TYPES.find(
                  (ct) => ct.value === value,
                )
                return (
                  <span
                    key={value}
                    className="inline-flex items-center gap-1 rounded-md bg-selected px-2 py-0.5 text-xs font-medium text-fg-body"
                  >
                    {contentType ? t(contentType.labelKey) : value}
                    <button
                      type="button"
                      onClick={() => handleToggleContentType(value)}
                      aria-label={t('common:buttons.remove')}
                      className="text-fg-hint hover:text-fg"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )
              })}
              <Select<ContentType>
                size="sm"
                className="flex-1 min-w-[140px]"
                value={null}
                onChange={handleToggleContentType}
                placeholder={
                  contentTypes.length === 0
                    ? t('scenes.selectContentTypes')
                    : t('scenes.addMore')
                }
                options={CONTENT_TYPES.filter(
                  (ct) => !contentTypes.includes(ct.value),
                ).map(({ value, labelKey }) => ({ value, label: t(labelKey) }))}
              />
            </div>
            <HeldBackHint
              type="scenes"
              keys={(scene.contentTypes ?? []).map(contentSceneKey)}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-4">
          {onDelete ? (
            <button
              type="button"
              onClick={onDelete}
              disabled={isDeleting}
              className="flex h-9 touch:h-11 items-center gap-1.5 px-3 text-sm font-medium text-fg-label hover:text-danger hover:bg-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
            >
              <Trash2 size={16} strokeWidth={1.5} />
              {isDeleting ? t('scenes.deleting') : t('scenes.delete')}
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-3">
            <Button type="button" variant="secondary" onClick={onCancel}>
              {t('common:buttons.cancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button type="button" onClick={handleSave} disabled={hasErrors}>
              {t('common:buttons.save', { defaultValue: 'Save' })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
