import { FolderOpen, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SubmitToLibraryDialog } from '~/features/song-library/components/SubmitToLibraryDialog'
import { usePermissions } from '~/provider/permissions-provider'
import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { SectionHeader } from '~/ui/page'
import { useToast } from '~/ui/toast'
import { CategoryCard } from './CategoryCard'
import { CategoryForm } from './CategoryForm'
import { UncategorizedSongsCard } from './UncategorizedSongsCard'
import {
  useCategories,
  useDeleteCategory,
  useUpsertCategory,
} from '../../hooks'
import type { SongCategory } from '../../types'
import type { SongSelection } from '../SongSelectionPicker'

type ModalState =
  | { type: 'none' }
  | { type: 'create' }
  | { type: 'edit'; category: SongCategory }
  | { type: 'delete'; category: SongCategory }
  | { type: 'submit'; initial: SongSelection }

export function CategoryManager() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { data: categories, isLoading, error } = useCategories()
  const upsertCategory = useUpsertCategory()
  const deleteCategory = useDeleteCategory()
  const canSubmit = usePermissions().hasPermission('songs.edit')

  const [modal, setModal] = useState<ModalState>({ type: 'none' })

  const handleCreate = async (name: string, value: number) => {
    const result = await upsertCategory.mutateAsync({ name, priority: value })
    if (result.success) {
      setModal({ type: 'none' })
      showToast(t('sections.categories.toast.created'), 'success')
    } else {
      showToast(t('sections.categories.toast.error'), 'error')
    }
  }

  const handleEdit = async (name: string, value: number) => {
    if (modal.type !== 'edit') return

    const result = await upsertCategory.mutateAsync({
      id: modal.category.id,
      name,
      priority: value,
    })
    if (result.success) {
      setModal({ type: 'none' })
      showToast(t('sections.categories.toast.updated'), 'success')
    } else {
      showToast(t('sections.categories.toast.error'), 'error')
    }
  }

  const handleToggleHidden = async (category: SongCategory) => {
    const result = await upsertCategory.mutateAsync({
      id: category.id,
      name: category.name,
      isHidden: category.isHidden === 1 ? 0 : 1,
    })
    if (result.success) {
      showToast(
        category.isHidden === 1
          ? t('sections.categories.toast.shown')
          : t('sections.categories.toast.hidden'),
        'success',
      )
    } else {
      showToast(t('sections.categories.toast.error'), 'error')
    }
  }

  const handleDelete = async () => {
    if (modal.type !== 'delete') return

    const success = await deleteCategory.mutateAsync(modal.category.id)
    if (success) {
      setModal({ type: 'none' })
      showToast(t('sections.categories.toast.deleted'), 'success')
    } else {
      showToast(t('sections.categories.toast.error'), 'error')
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-fg-hint" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8 text-danger">
        {t('sections.categories.toast.error')}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title={t('sections.categories.title')}
        description={t('sections.categories.description')}
        actions={
          <Button
            onClick={() => setModal({ type: 'create' })}
            className="gap-2 whitespace-nowrap shrink-0"
          >
            <Plus size={16} strokeWidth={1.5} />
            {t('sections.categories.addCategory')}
          </Button>
        }
      />

      {/* Uncategorized Songs */}
      <UncategorizedSongsCard />

      {categories && categories.length > 0 ? (
        <div className="space-y-2">
          {categories.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              onEdit={() => setModal({ type: 'edit', category })}
              onDelete={() => setModal({ type: 'delete', category })}
              onToggleHidden={() => handleToggleHidden(category)}
              onSubmitToLibrary={
                canSubmit
                  ? () =>
                      setModal({
                        type: 'submit',
                        initial: { categoryIds: [category.id], songs: [] },
                      })
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 border border-dashed border-line rounded-lg">
          <FolderOpen size={48} className="mx-auto text-fg-hint mb-3" />
          <p className="text-fg-label font-medium">
            {t('sections.categories.noCategories')}
          </p>
          <p className="text-sm text-fg-hint mt-1">
            {t('sections.categories.noCategoriesDescription')}
          </p>
        </div>
      )}

      {/* Create/Edit Modal */}
      {(modal.type === 'create' || modal.type === 'edit') && (
        <CategoryForm
          isOpen={true}
          category={modal.type === 'edit' ? modal.category : undefined}
          onSubmit={modal.type === 'create' ? handleCreate : handleEdit}
          onCancel={() => setModal({ type: 'none' })}
          isLoading={upsertCategory.isPending}
        />
      )}

      {/* Delete Confirmation */}
      {modal.type === 'delete' && (
        <ConfirmModal
          isOpen={true}
          title={t('sections.categories.modals.delete.title')}
          message={t('sections.categories.modals.delete.message', {
            name: modal.category.name,
          })}
          confirmLabel={
            deleteCategory.isPending
              ? t('sections.categories.uncategorized.modals.deleteAll.deleting')
              : t('sections.categories.modals.delete.confirm')
          }
          cancelLabel={t('common:buttons.cancel', 'Cancel')}
          onConfirm={handleDelete}
          onCancel={() => setModal({ type: 'none' })}
          variant="danger"
          isLoading={deleteCategory.isPending}
        />
      )}

      {modal.type === 'submit' && (
        <SubmitToLibraryDialog
          isOpen={true}
          initial={modal.initial}
          onClose={() => setModal({ type: 'none' })}
        />
      )}
    </div>
  )
}
