import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ScreenBackgroundConfig } from '~/features/presentation/types'
import { CategoryPicker } from './CategoryPicker'
import { SongBackgroundField } from './SongBackgroundField'
import { TagPicker } from './TagPicker'

export interface SongMetadata {
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  timeSignature: string | null
  theme: string | null
  altTheme: string | null
  hymnNumber: string | null
  keyLine: string | null
  presentationOrder: string | null
  sourceFilename: string | null
}

export const defaultSongMetadata: SongMetadata = {
  author: null,
  copyright: null,
  ccli: null,
  tempo: null,
  timeSignature: null,
  theme: null,
  altTheme: null,
  hymnNumber: null,
  keyLine: null,
  presentationOrder: null,
  sourceFilename: null,
}

interface SongDetailsSectionProps {
  title: string
  categoryId: number | null
  tagIds: number[]
  metadata: SongMetadata
  isLoading?: boolean
  isNew?: boolean
  presentationCount?: number
  lastManualEdit?: number | null
  onTitleChange: (title: string) => void
  onCategoryChange: (categoryId: number | null) => void
  onTagsChange: (tagIds: number[]) => void
  onMetadataChange: (field: keyof SongMetadata, value: string | null) => void
  /** The song's own background; edited only where `onBackgroundChange` is given */
  background?: ScreenBackgroundConfig | null
  onBackgroundChange?: (background: ScreenBackgroundConfig | null) => void
  /** Unique prefix for input IDs to avoid conflicts when used in modals */
  idPrefix?: string
  /**
   * Where the category and tag dropdowns render. Inside a native `<dialog>`
   * opened with `showModal()` the default (`document.body`) is painted below
   * the dialog's top layer and cannot be clicked at all, so a modal host must
   * hand its own dialog element down here.
   */
  portalContainer?: HTMLElement | null
}

export function SongDetailsSection({
  title,
  categoryId,
  tagIds,
  metadata,
  isLoading = false,
  isNew = false,
  presentationCount = 0,
  lastManualEdit,
  onTitleChange,
  onCategoryChange,
  onTagsChange,
  onMetadataChange,
  background = null,
  onBackgroundChange,
  idPrefix = '',
  portalContainer,
}: SongDetailsSectionProps) {
  const { t, i18n } = useTranslation(['songs'])
  const [showDetails, setShowDetails] = useState(false)

  const handleMetadataFieldChange = (
    field: keyof SongMetadata,
    value: string,
  ) => {
    onMetadataChange(field, value || null)
  }

  // Check if there's any metadata to show in the collapsed summary
  const hasMetadata = metadata.author || metadata.hymnNumber

  const inputId = (name: string) => `${idPrefix}${name}`

  return (
    <div className="bg-panel rounded-lg border border-line p-6">
      <div className="space-y-4">
        {/* Title */}
        <div>
          <label
            htmlFor={inputId('title')}
            className="block text-sm font-medium text-fg-body mb-1"
          >
            {t('editor.titlePlaceholder').replace('...', '')}
          </label>
          {isLoading ? (
            <div className="w-full h-10 bg-field rounded-lg animate-pulse" />
          ) : (
            <input
              id={inputId('title')}
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg"
              placeholder={t('editor.titlePlaceholder')}
            />
          )}
        </div>

        {/* Key Line (always visible) */}
        <div>
          <label
            htmlFor={inputId('keyLine')}
            className="block text-sm font-medium text-fg-body mb-1"
          >
            {t('metadata.keyLine')}
          </label>
          {isLoading ? (
            <div className="w-full h-10 bg-field rounded-lg animate-pulse" />
          ) : (
            <input
              id={inputId('keyLine')}
              type="text"
              value={metadata.keyLine || ''}
              onChange={(e) =>
                handleMetadataFieldChange('keyLine', e.target.value)
              }
              className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg"
              placeholder={t('metadata.keyLinePlaceholder')}
            />
          )}
        </div>

        {/* Category */}
        <div>
          <label className="block text-sm font-medium text-fg-body mb-1">
            {t('category.name')}
          </label>
          {isLoading ? (
            <div className="w-full h-10 bg-field rounded-lg animate-pulse" />
          ) : (
            <CategoryPicker
              value={categoryId}
              onChange={onCategoryChange}
              portalContainer={portalContainer}
            />
          )}
        </div>

        {/* Tags (orthogonal to category — multi-assignable audience labels) */}
        <div>
          <label className="block text-sm font-medium text-fg-body mb-1">
            {t('tags.name')}
          </label>
          <p className="text-xs text-fg-hint mb-2">{t('tags.helper')}</p>
          {isLoading ? (
            <div className="w-full h-10 bg-field rounded-lg animate-pulse" />
          ) : (
            <TagPicker
              value={tagIds}
              onChange={onTagsChange}
              portalContainer={portalContainer}
            />
          )}
        </div>

        {/* Background (the song's own, over the screens' song backgrounds) */}
        {onBackgroundChange &&
          (isLoading ? (
            <div className="w-full h-10 bg-field rounded-lg animate-pulse" />
          ) : (
            <SongBackgroundField
              value={background}
              onChange={onBackgroundChange}
              portalContainer={portalContainer}
            />
          ))}

        {/* Collapsible Details Section */}
        <div className="border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setShowDetails(!showDetails)}
            className="flex items-center gap-2 text-sm font-medium text-fg-body hover:text-fg transition-colors"
          >
            {showDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            {t('metadata.detailsSection')}
            {!showDetails && hasMetadata && (
              <span className="text-xs text-fg-hint ml-2">
                {[
                  metadata.author,
                  metadata.hymnNumber && `#${metadata.hymnNumber}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </button>

          {showDetails && !isLoading && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Author */}
              <div>
                <label
                  htmlFor={inputId('author')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.author')}
                </label>
                <input
                  id={inputId('author')}
                  type="text"
                  value={metadata.author || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('author', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Copyright */}
              <div>
                <label
                  htmlFor={inputId('copyright')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.copyright')}
                </label>
                <input
                  id={inputId('copyright')}
                  type="text"
                  value={metadata.copyright || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('copyright', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* CCLI */}
              <div>
                <label
                  htmlFor={inputId('ccli')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.ccli')}
                </label>
                <input
                  id={inputId('ccli')}
                  type="text"
                  value={metadata.ccli || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('ccli', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Hymn Number */}
              <div>
                <label
                  htmlFor={inputId('hymnNumber')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.hymnNumber')}
                </label>
                <input
                  id={inputId('hymnNumber')}
                  type="text"
                  value={metadata.hymnNumber || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('hymnNumber', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Tempo */}
              <div>
                <label
                  htmlFor={inputId('tempo')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.tempo')}
                </label>
                <input
                  id={inputId('tempo')}
                  type="text"
                  value={metadata.tempo || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('tempo', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Time Signature */}
              <div>
                <label
                  htmlFor={inputId('timeSignature')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.timeSignature')}
                </label>
                <input
                  id={inputId('timeSignature')}
                  type="text"
                  value={metadata.timeSignature || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('timeSignature', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Theme */}
              <div>
                <label
                  htmlFor={inputId('theme')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.theme')}
                </label>
                <input
                  id={inputId('theme')}
                  type="text"
                  value={metadata.theme || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('theme', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Alternative Theme */}
              <div>
                <label
                  htmlFor={inputId('altTheme')}
                  className="block text-sm font-medium text-fg-body mb-1"
                >
                  {t('metadata.altTheme')}
                </label>
                <input
                  id={inputId('altTheme')}
                  type="text"
                  value={metadata.altTheme || ''}
                  onChange={(e) =>
                    handleMetadataFieldChange('altTheme', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-panel border border-line rounded-lg focus:ring-2 focus:ring-focus focus:border-focus text-fg text-sm"
                />
              </div>

              {/* Source File Path (read-only) */}
              {metadata.sourceFilename && (
                <div className="sm:col-span-2">
                  <label
                    htmlFor={inputId('sourceFilename')}
                    className="block text-sm font-medium text-fg-body mb-1"
                  >
                    {t('metadata.sourceFilename')}
                  </label>
                  <input
                    id={inputId('sourceFilename')}
                    type="text"
                    value={metadata.sourceFilename || ''}
                    readOnly
                    className="w-full px-3 py-2 bg-field border border-line rounded-lg text-fg-label text-sm cursor-not-allowed"
                  />
                </div>
              )}

              {/* Presentation Order (read-only) */}
              {metadata.presentationOrder && (
                <div className="sm:col-span-2">
                  <label
                    htmlFor={inputId('presentationOrder')}
                    className="block text-sm font-medium text-fg-body mb-1"
                  >
                    {t('metadata.presentationOrder')}
                  </label>
                  <input
                    id={inputId('presentationOrder')}
                    type="text"
                    value={metadata.presentationOrder || ''}
                    readOnly
                    className="w-full px-3 py-2 bg-field border border-line rounded-lg text-fg-label text-sm cursor-not-allowed"
                  />
                </div>
              )}

              {/* Tracking Stats (read-only) */}
              {!isNew && (
                <>
                  <div>
                    <label
                      htmlFor={inputId('presentationCount')}
                      className="block text-sm font-medium text-fg-body mb-1"
                    >
                      {t('metadata.presentationCount')}
                    </label>
                    <input
                      id={inputId('presentationCount')}
                      type="text"
                      value={presentationCount}
                      readOnly
                      className="w-full px-3 py-2 bg-field border border-line rounded-lg text-fg-label text-sm cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={inputId('lastManualEdit')}
                      className="block text-sm font-medium text-fg-body mb-1"
                    >
                      {t('metadata.lastManualEdit')}
                    </label>
                    <input
                      id={inputId('lastManualEdit')}
                      type="text"
                      value={
                        lastManualEdit
                          ? new Date(lastManualEdit).toLocaleString(
                              i18n.language,
                            )
                          : t('metadata.neverEdited')
                      }
                      readOnly
                      className="w-full px-3 py-2 bg-field border border-line rounded-lg text-fg-label text-sm cursor-not-allowed"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
