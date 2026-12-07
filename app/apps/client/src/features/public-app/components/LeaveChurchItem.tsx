import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { appHomeOf } from '../service/appHome'
import { forgetChurchBinding, getChurchBinding } from '../service/churchBinding'
import { pageChurch } from '../service/pageChurch'

/**
 * Forgets the church this page runs; the browser opens another it keeps
 * (forgetChurchBinding makes it active), or a guest's app when it keeps none.
 */
function leavePageChurch() {
  const church = pageChurch()
  if (church) forgetChurchBinding(church.churchId)
  window.location.replace(appHomeOf(getChurchBinding()))
}

/**
 * The web app's way out of its church (account menu): the device forgets
 * the church, its database too, and opens as a guest. A web app is bound
 * to one user, so it has no other way to sign out.
 */
export function LeaveChurchItem() {
  const { t } = useTranslation('users')
  const [confirming, setConfirming] = useState(false)
  if (!pageChurch()) return null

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
        onConfirm={() => leavePageChurch()}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
