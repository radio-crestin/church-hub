import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { appHomeOf } from '../service/appHome'
import {
  activateChurch,
  forgetChurchBinding,
  getChurchBinding,
  listChurchBindings,
} from '../service/churchBinding'

/**
 * Forgets the open church; the browser opens another it keeps, or a
 * guest's app when it keeps none.
 */
function leaveActiveChurch() {
  const active = getChurchBinding()
  if (active) forgetChurchBinding(active.churchId)
  const next = listChurchBindings()[0] ?? null
  if (next) activateChurch(next.churchId)
  window.location.replace(appHomeOf(next))
}

/**
 * The web app's way out of its church (account menu): the device forgets
 * the church, its database too, and opens as a guest. A web app is bound
 * to one user, so it has no other way to sign out.
 */
export function LeaveChurchItem() {
  const { t } = useTranslation('users')
  const [confirming, setConfirming] = useState(false)
  if (!getChurchBinding()) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-sm font-medium text-fg hover:bg-hover"
      >
        <LogOut strokeWidth={1.5} className="h-4 w-4" />
        {t('leaveChurch.button')}
      </button>
      <ConfirmModal
        isOpen={confirming}
        title={t('leaveChurch.title')}
        message={t('leaveChurch.message')}
        confirmLabel={t('leaveChurch.button')}
        cancelLabel={t('leaveChurch.cancel')}
        variant="danger"
        onConfirm={() => leaveActiveChurch()}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
