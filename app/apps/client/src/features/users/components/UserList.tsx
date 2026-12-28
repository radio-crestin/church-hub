import { Plus, Search, Users } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { hasChurchPc, hasPcTools } from '~/features/app-runtime'
import { useUserDeviceCounts } from '~/features/cloud-devices'
import { ChurchPageCard } from '~/features/public-access'
import { usePermissions } from '~/provider/permissions-provider'
import { SectionHeader } from '~/ui/page'
import { AdministratorInviteConfirm } from './AdministratorInviteConfirm'
import { NewUserDialog } from './NewUserDialog'
import { UserCard } from './UserCard'
import type { UserFormData } from './UserForm'
import { UserFormDialog } from './UserFormDialog'
import { UserQRModal } from './UserQRModal'
import { ConfirmModal } from '../../../ui/modal/ConfirmModal'
import { ClearSearchButton } from '../../../ui/search'
import { useToast } from '../../../ui/toast'
import {
  useDeleteUser,
  useRegenerateToken,
  useSetUserPassword,
  useUpdatePermissions,
  useUpdateUser,
  useUsers,
} from '../hooks'
import type { UserWithPermissions } from '../types'
import { controlsEverything } from '../utils/controlsEverything'

type ModalState =
  | { type: 'none' }
  | { type: 'create' }
  | { type: 'edit'; user: UserWithPermissions }
  | { type: 'qr'; user: UserWithPermissions }
  | { type: 'administratorInvite'; user: UserWithPermissions }
  | { type: 'delete'; user: UserWithPermissions }
  | { type: 'deactivate'; user: UserWithPermissions }
  | { type: 'regenerate'; user: UserWithPermissions }

export function UserList() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const { data: users, isLoading, error } = useUsers()
  const updateUser = useUpdateUser()
  const deleteUser = useDeleteUser()
  const updatePermissions = useUpdatePermissions()
  const setUserPassword = useSetUserPassword()
  const regenerateToken = useRegenerateToken()
  const deviceCounts = useUserDeviceCounts()
  const { hasPermission } = usePermissions()

  const [modal, setModal] = useState<ModalState>({ type: 'none' })
  const [search, setSearch] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Order: super admin first, then active users, then inactive — each group
  // sorted by name. A search box filters by name within that order.
  const visibleUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (users ?? [])
      .filter((u) => !q || u.name.toLowerCase().includes(q))
      .sort((a, b) => {
        if (a.isSuperAdmin !== b.isSuperAdmin) return a.isSuperAdmin ? -1 : 1
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
        return a.name.localeCompare(b.name)
      })
  }, [users, search])
  const handleEdit = async (data: UserFormData) => {
    if (modal.type !== 'edit') return

    try {
      await updateUser.mutateAsync({
        id: modal.user.id,
        input: { name: data.name, email: data.email || null },
      })
      await updatePermissions.mutateAsync({
        id: modal.user.id,
        permissions: data.permissions,
      })
      // Apply a password change only when intended (undefined = leave as-is).
      if (data.password !== undefined) {
        await setUserPassword.mutateAsync({
          id: modal.user.id,
          password: data.password,
        })
      }
      setModal({ type: 'none' })
      showToast(t('sections.users.toast.updated'), 'success')
    } catch {
      showToast(t('sections.users.toast.error'), 'error')
    }
  }

  const handleDelete = async () => {
    if (modal.type !== 'delete') return

    try {
      await deleteUser.mutateAsync(modal.user.id)
      setModal({ type: 'none' })
      deviceCounts.refresh()
      showToast(t('sections.users.toast.deleted'), 'success')
    } catch {
      showToast(t('sections.users.toast.error'), 'error')
    }
  }

  const handleRegenerateToken = async () => {
    if (modal.type !== 'regenerate') return

    try {
      const result = await regenerateToken.mutateAsync(modal.user.id)
      handleShowQR(result.user)
      showToast(t('sections.users.toast.tokenRegenerated'), 'success')
    } catch {
      showToast(t('sections.users.toast.error'), 'error')
    }
  }

  const setActive = async (user: UserWithPermissions, isActive: boolean) => {
    try {
      await updateUser.mutateAsync({ id: user.id, input: { isActive } })
      setModal({ type: 'none' })
      if (!isActive) deviceCounts.refresh()
      showToast(t('sections.users.toast.updated'), 'success')
    } catch {
      showToast(t('sections.users.toast.error'), 'error')
    }
  }

  // Deactivating signs out the user's cloud devices: asked first, if any.
  const handleToggleActive = (user: UserWithPermissions) => {
    if (user.isActive && deviceCounts.countFor(user.id) > 0) {
      setModal({ type: 'deactivate', user })
    } else {
      setActive(user, !user.isActive)
    }
  }

  const devicesNote = (user: UserWithPermissions) => {
    const count = deviceCounts.countFor(user.id)
    if (count === 0) return null
    return (
      <p className="text-sm text-fg" data-testid="user-devices-signed-out">
        {t('sections.users.modals.devicesSignedOut', { count })}
      </p>
    )
  }

  // An administrator's sign-in link controls everything: asked first.
  const handleShowQR = (user: UserWithPermissions) => {
    setModal(
      controlsEverything(user)
        ? { type: 'administratorInvite', user }
        : { type: 'qr', user },
    )
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-fg-label" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8 text-danger">
        {t('sections.users.toast.error')}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title={t('sections.users.title')}
        description={t('sections.users.description')}
        actions={
          <button
            type="button"
            onClick={() => setModal({ type: 'create' })}
            className="flex items-center gap-2 h-8 touch:h-11 px-3 font-medium bg-primary hover:bg-primary/90
            text-white rounded-lg transition-colors text-sm"
          >
            <Plus strokeWidth={1.5} size={16} />
            {t('sections.users.addUser')}
          </button>
        }
      />

      {/* The PC publishes the church's page, so it is chosen there. */}
      {hasPcTools() && <ChurchPageCard canEdit={hasPermission('users.edit')} />}

      {users && users.length > 0 && (
        <div className="relative">
          <Search
            strokeWidth={1.5}
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-hint"
          />
          <input
            ref={searchInputRef}
            type="text"
            inputMode="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('sections.users.searchPlaceholder')}
            className={`h-9 touch:h-11 w-full rounded-[10px] bg-field pl-9 text-sm text-fg placeholder:text-fg-hint outline-none focus:ring-1 focus:ring-inset focus:ring-focus ${
              search ? 'pr-9' : 'pr-3'
            }`}
          />
          {search && (
            <ClearSearchButton
              inputRef={searchInputRef}
              onClear={() => setSearch('')}
            />
          )}
        </div>
      )}

      {users && users.length > 0 ? (
        visibleUsers.length > 0 ? (
          <div className="grid gap-3">
            {visibleUsers.map((user) => (
              <UserCard
                key={user.id}
                user={user}
                onEdit={(u) => setModal({ type: 'edit', user: u })}
                onDelete={(u) => setModal({ type: 'delete', user: u })}
                onShowQR={hasChurchPc() ? handleShowQR : undefined}
                onRegenerateToken={(u) =>
                  setModal({ type: 'regenerate', user: u })
                }
                onToggleActive={handleToggleActive}
              />
            ))}
          </div>
        ) : (
          <p className="text-center py-8 text-sm text-fg-hint">
            {t('sections.users.noResults')}
          </p>
        )
      ) : (
        <div className="text-center py-12 border border-dashed border-line rounded-lg">
          <Users
            strokeWidth={1.5}
            size={48}
            className="mx-auto text-fg-hint mb-3"
          />
          <p className="text-fg-label font-medium">
            {t('sections.users.noUsers')}
          </p>
          <p className="text-sm text-fg-hint mt-1">
            {t('sections.users.noUsersDescription')}
          </p>
        </div>
      )}

      <NewUserDialog
        open={modal.type === 'create'}
        onClose={() => setModal({ type: 'none' })}
        onCreated={(user) => hasChurchPc() && setModal({ type: 'qr', user })}
      />
      <UserFormDialog
        open={modal.type === 'edit'}
        user={modal.type === 'edit' ? modal.user : undefined}
        onSubmit={handleEdit}
        onClose={() => setModal({ type: 'none' })}
        isLoading={updateUser.isPending}
      />

      {modal.type === 'administratorInvite' && (
        <AdministratorInviteConfirm
          name={modal.user.name}
          onConfirm={() => setModal({ type: 'qr', user: modal.user })}
          onCancel={() => setModal({ type: 'none' })}
        />
      )}

      {/* QR Code Modal */}
      {modal.type === 'qr' && (
        <UserQRModal
          isOpen={true}
          userName={modal.user.name}
          token={modal.user.token}
          userId={modal.user.id}
          onClose={() => setModal({ type: 'none' })}
        />
      )}

      {/* Delete Confirmation */}
      {modal.type === 'delete' && (
        <ConfirmModal
          isOpen={true}
          title={t('sections.users.modals.delete.title')}
          message={t('sections.users.modals.delete.message', {
            name: modal.user.name,
          })}
          confirmLabel={t('sections.users.modals.delete.confirm')}
          cancelLabel={t('sections.users.modals.cancel')}
          onConfirm={handleDelete}
          onCancel={() => setModal({ type: 'none' })}
          variant="danger"
          testId="user-delete-confirm"
        >
          {devicesNote(modal.user)}
        </ConfirmModal>
      )}

      {/* Deactivate Confirmation (only for a user with cloud devices) */}
      {modal.type === 'deactivate' && (
        <ConfirmModal
          isOpen={true}
          title={t('sections.users.modals.deactivate.title')}
          message={t('sections.users.modals.deactivate.message', {
            name: modal.user.name,
          })}
          confirmLabel={t('sections.users.modals.deactivate.confirm')}
          cancelLabel={t('sections.users.modals.cancel')}
          onConfirm={() => setActive(modal.user, false)}
          onCancel={() => setModal({ type: 'none' })}
          testId="user-deactivate-confirm"
          isLoading={updateUser.isPending}
        >
          {devicesNote(modal.user)}
        </ConfirmModal>
      )}

      {/* Regenerate Token Confirmation */}
      {modal.type === 'regenerate' && (
        <ConfirmModal
          isOpen={true}
          title={t('sections.users.modals.regenerate.title')}
          message={t('sections.users.modals.regenerate.message', {
            name: modal.user.name,
          })}
          confirmLabel={t('sections.users.modals.regenerate.confirm')}
          cancelLabel={t('sections.users.modals.cancel')}
          onConfirm={handleRegenerateToken}
          onCancel={() => setModal({ type: 'none' })}
        />
      )}
    </div>
  )
}
