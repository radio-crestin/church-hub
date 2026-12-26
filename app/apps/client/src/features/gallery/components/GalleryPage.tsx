import { Images, Info, Loader2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  useBackgroundMediaList,
  useDeleteBackgroundMedia,
} from '~/features/background-media/hooks'
import {
  type BackgroundMedia,
  MediaProblemError,
} from '~/features/background-media/service'
import { EmptyLibraryPage } from '~/features/sync'
import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { useHasPermission } from '~/ui/PermissionGate'
import { EmptyState, Page, PageHeader, PagePanel } from '~/ui/page'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { GalleryFilterTabs } from './GalleryFilterTabs'
import { GalleryItemCard } from './GalleryItemCard'
import { GalleryPreviewModal } from './GalleryPreviewModal'
import { GalleryUploadButton } from './GalleryUploadButton'
import { useGalleryUpload } from '../hooks/useGalleryUpload'
import { usePresentGalleryItem } from '../hooks/usePresentGalleryItem'
import type { GalleryFilter } from '../types'

const logger = createLogger('app:gallery')

/**
 * Every uploaded image and video in one place: upload several at once, filter
 * by kind, preview at full size, present on the screens and delete. The same files are offered as
 * screen and song backgrounds.
 */
export function GalleryPage() {
  const { t } = useTranslation('gallery')
  const { showToast } = useToast()
  const canEdit = useHasPermission('displays.edit')
  const canPresent = useHasPermission('control_room.control')
  const { present, stateOf } = usePresentGalleryItem()
  const {
    data: media = [],
    isLoading,
    error,
    refetch,
  } = useBackgroundMediaList()
  const deleteMutation = useDeleteBackgroundMedia()
  const { uploadFiles, progress, heavyGifWarning } = useGalleryUpload()
  const [filter, setFilter] = useState<GalleryFilter>('all')
  const [previewMedia, setPreviewMedia] = useState<BackgroundMedia | null>(null)
  const [pendingDelete, setPendingDelete] = useState<BackgroundMedia | null>(
    null,
  )

  const counts = useMemo<Record<GalleryFilter, number>>(
    () => ({
      all: media.length,
      image: media.filter((item) => item.kind === 'image').length,
      video: media.filter((item) => item.kind === 'video').length,
    }),
    [media],
  )

  const items =
    filter === 'all' ? media : media.filter((item) => item.kind === filter)

  const confirmDelete = () => {
    if (!pendingDelete) return
    const target = pendingDelete
    setPendingDelete(null)

    deleteMutation.mutate(target.id, {
      onError: (error) => {
        logger.error(`Delete of ${target.id} failed`, error)
        showToast(t('delete.failed'), 'error')
      },
    })
  }

  const renderContent = () => {
    if (isLoading) {
      return (
        <div
          role="status"
          data-testid="gallery-loading"
          className="flex flex-col items-center gap-3 py-16 text-sm text-fg-hint"
        >
          <Loader2 className="size-8 animate-spin" aria-hidden="true" />
          {t('loading')}
        </div>
      )
    }

    if (error) {
      return (
        <div
          role="alert"
          data-testid="gallery-load-error"
          className="flex flex-col items-center gap-3 py-16 text-center"
        >
          <p className="text-sm text-danger">
            {t(
              error instanceof MediaProblemError &&
                error.problem === 'forbidden'
                ? 'errors.forbidden'
                : 'errors.offline',
            )}
          </p>
          <Button type="button" onClick={() => refetch()}>
            {t('common:buttons.retry')}
          </Button>
        </div>
      )
    }

    if (items.length === 0) {
      return (
        <EmptyLibraryPage>
          <EmptyState
            icon={Images}
            title={t(`empty.${filter}`)}
            hint={t('empty.hint')}
            testId="gallery-empty"
          />
        </EmptyLibraryPage>
      )
    }

    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {items.map((item) => (
          <GalleryItemCard
            key={item.id}
            media={item}
            presentState={stateOf(item.id)}
            onPreview={() => setPreviewMedia(item)}
            onPresent={canPresent ? () => present(item) : undefined}
            onDelete={canEdit ? () => setPendingDelete(item) : undefined}
          />
        ))}
      </div>
    )
  }

  return (
    <Page testId="gallery-page">
      <PageHeader
        title={t('title')}
        actions={
          canEdit && (
            <GalleryUploadButton
              progress={progress}
              onFilesSelected={(files) => void uploadFiles(files)}
            />
          )
        }
      />

      <PagePanel>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <GalleryFilterTabs
            value={filter}
            counts={counts}
            onChange={setFilter}
          />
          <p className="flex items-start gap-1.5 text-xs text-fg-hint">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="touch:hidden">{t('usageNote')}</span>
            <span className="hidden touch:inline">{t('usageNoteTouch')}</span>
          </p>
        </div>

        {renderContent()}
      </PagePanel>

      <GalleryPreviewModal
        media={previewMedia}
        onClose={() => setPreviewMedia(null)}
        onPresent={canPresent ? present : undefined}
        presentState={previewMedia ? stateOf(previewMedia.id) : 'idle'}
      />

      <ConfirmModal
        isOpen={pendingDelete !== null}
        title={t('delete.confirmTitle')}
        message={t('delete.confirmMessage')}
        confirmLabel={t('delete.confirm')}
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {heavyGifWarning}
    </Page>
  )
}
