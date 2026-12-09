import { Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { hasChurchPc } from '~/features/app-runtime'
import { usePermissions } from '~/provider/permissions-provider'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { BackgroundMediaTile } from './BackgroundMediaTile'
import { BackgroundMediaUploadButton } from './BackgroundMediaUploadButton'
import {
  useBackgroundMediaList,
  useConfirmHeavyGifUpload,
  useDeleteBackgroundMedia,
  useUploadBackgroundMedia,
} from '../hooks'
import type {
  BackgroundMedia,
  BackgroundMediaKind,
  BackgroundMediaSelection,
} from '../service'
import { uploadErrorValues } from '../utils/uploadErrorValues'
import { validateBackgroundMediaFile } from '../utils/validateBackgroundMediaFile'

const logger = createLogger('app:background-media')

interface BackgroundMediaPickerProps {
  /** Which uploads the grid lists */
  kind: BackgroundMediaKind
  /** The stored URL of the chosen file */
  value?: string
  /**
   * Called with the chosen file. An upload may be of the other kind (a JPG
   * picked while choosing a video): the caller switches to its `kind`.
   * When the chosen file is deleted it is called with an empty `url`.
   */
  onChange: (selection: BackgroundMediaSelection) => void
}

/**
 * Lists the uploaded images or videos, uploads new ones (selecting each as it
 * arrives, whichever its kind) and deletes them. Uploading and deleting need
 * `displays.edit`, listing needs `displays.view` — as the server enforces.
 */
export function BackgroundMediaPicker({
  kind,
  value,
  onChange,
}: BackgroundMediaPickerProps) {
  const { t, i18n } = useTranslation('presentation')
  const { showToast } = useToast()
  const { hasPermission } = usePermissions()
  const canView = hasPermission('displays.view')
  const canEdit = hasPermission('displays.edit')
  // The gallery's files are on the church computer.
  const galleryHere = !isWebApp || hasChurchPc()
  const {
    data: media = [],
    isLoading,
    isError,
  } = useBackgroundMediaList({ enabled: canView && galleryHere })
  const uploadMutation = useUploadBackgroundMedia()
  const deleteMutation = useDeleteBackgroundMedia()
  const { confirmUpload, modal: heavyGifWarning } = useConfirmHeavyGifUpload()
  const [pendingDelete, setPendingDelete] = useState<BackgroundMedia | null>(
    null,
  )

  // An upload can take minutes: report its result to the latest `onChange`, so
  // edits made meanwhile (opacity, colour) are not overwritten by a stale one.
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const items = media.filter((item) => item.kind === kind)

  const handleFileSelected = async (file: File) => {
    const refusal = validateBackgroundMediaFile(file)
    if (refusal) {
      showToast(t(`screens.background.errors.${refusal}`), 'error')
      return
    }
    if (!(await confirmUpload([file]))) return

    uploadMutation.mutate(file, {
      onSuccess: (uploaded) => onChangeRef.current(uploaded),
      onError: (error) => {
        logger.error(`Upload of ${file.name} failed`, error)
        const { code, values } = uploadErrorValues(error, i18n.language)
        showToast(t(`screens.background.errors.${code}`, values), 'error')
      },
    })
  }

  const confirmDelete = () => {
    if (!pendingDelete) return
    const target = pendingDelete
    setPendingDelete(null)

    deleteMutation.mutate(target.id, {
      // Don't leave the screen pointing at a file that no longer exists.
      onSuccess: () => {
        if (target.url === value) {
          onChangeRef.current({ kind: target.kind, url: '' })
        }
      },
      onError: (error) => {
        logger.error(`Delete of ${target.id} failed`, error)
        showToast(t('screens.background.errors.deleteFailed'), 'error')
      },
    })
  }

  if (!canView) {
    return (
      <p
        data-testid="background-media-no-permission"
        className="text-xs text-fg-hint"
      >
        {t('screens.background.noViewPermission')}
      </p>
    )
  }

  if (!galleryHere) {
    return (
      <p
        data-testid="background-media-needs-church-pc"
        className="text-xs text-fg-hint"
      >
        {t('common:churchPc.reasons.gallery')}
      </p>
    )
  }

  return (
    <div data-testid="background-media-picker" className="space-y-2">
      {canEdit && (
        <BackgroundMediaUploadButton
          isUploading={uploadMutation.isPending}
          progress={uploadMutation.progress}
          onFileSelected={(file) => void handleFileSelected(file)}
        />
      )}

      {isLoading ? (
        <div className="flex justify-center py-3">
          <Loader2 className="h-5 w-5 animate-spin text-fg-hint" />
        </div>
      ) : isError ? (
        <p className="text-xs text-fg">
          {t('screens.background.errors.loadFailed')}
        </p>
      ) : items.length === 0 ? (
        <p
          data-testid="background-media-empty"
          className="rounded-lg border border-dashed border-line-strong px-3 py-4 text-center text-xs text-fg-hint"
        >
          {t(`screens.background.empty.${kind}`)}
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2 p-0.5 sm:grid-cols-4 md:grid-cols-3">
          {items.map((item) => (
            <BackgroundMediaTile
              key={item.id}
              media={item}
              isSelected={item.url === value}
              onSelect={() => onChange(item)}
              onDelete={canEdit ? () => setPendingDelete(item) : undefined}
            />
          ))}
        </div>
      )}

      {canEdit && (
        <p className="text-xs text-fg-hint">
          {t('screens.background.hint.any')}
        </p>
      )}

      <ConfirmModal
        isOpen={pendingDelete !== null}
        title={t('screens.background.deleteConfirmTitle')}
        message={t('screens.background.deleteConfirm')}
        confirmLabel={t('screens.background.delete')}
        variant="danger"
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {heavyGifWarning}
    </div>
  )
}
