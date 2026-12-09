import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import {
  menuIconClass,
  menuIconSlotClass,
  menuItemClass,
} from './menuItemClass'
import { appHomeOf } from '../../service/appHome'
import {
  forgetChurchBinding,
  getChurchBinding,
} from '../../service/churchBinding'
import { pageChurch } from '../../service/pageChurch'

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
 * The church menu's way out of the church open here: the device forgets
 * it, its database too, after a confirmation.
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
        className={menuItemClass}
        data-testid="church-menu-leave"
      >
        <span className={menuIconSlotClass}>
          <LogOut strokeWidth={1.5} className={menuIconClass} />
        </span>
        <span className="truncate">{t('leaveChurch.button')}</span>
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
