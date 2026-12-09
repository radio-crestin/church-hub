import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings'
import { Button } from '~/ui/button/Button'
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
 * Settings › Church Hub Cloud on the web app, at the bottom: leaving the
 * church on this device (it forgets the church and its data), rare and
 * not undone, so here rather than in the church menu, after a
 * confirmation.
 */
export function LeaveChurchSection() {
  const { t } = useTranslation('users')
  const [confirming, setConfirming] = useState(false)
  const church = pageChurch()
  if (!church) return null

  return (
    <SettingsSection
      title={t('leaveChurch.sectionTitle')}
      description={t('leaveChurch.sectionBody')}
      testId="leave-church-section"
    >
      <Button
        variant="outline"
        className="max-md:min-h-11"
        onClick={() => setConfirming(true)}
        data-testid="leave-church"
      >
        <LogOut strokeWidth={1.5} className="h-4 w-4" />
        {t('leaveChurch.button')}
      </Button>
      <ConfirmModal
        isOpen={confirming}
        title={t('leaveChurch.title', {
          church: church.churchName ?? t('leaveChurch.thisChurch'),
        })}
        message={t('leaveChurch.message')}
        confirmLabel={t('leaveChurch.button')}
        cancelLabel={t('leaveChurch.cancel')}
        variant="danger"
        onConfirm={() => leavePageChurch()}
        onCancel={() => setConfirming(false)}
      />
    </SettingsSection>
  )
}
