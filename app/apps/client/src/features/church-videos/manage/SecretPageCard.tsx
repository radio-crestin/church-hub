import { Lock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsStatusDot } from '~/features/settings'
import { Button } from '~/ui/button/Button'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { AddressRow } from '../components/AddressRow'
import { useChurchVideoActions } from '../hooks/useChurchVideos'
import type { ChurchVideos } from '../service/churchVideosApi'
import { videoErrorText } from '../utils/videoErrorText'

/** The page with all the church's videos: its link, a new one, or none. */
export function SecretPageCard({ page }: { page: ChurchVideos['page'] }) {
  const { t } = useTranslation('videos')
  const { showToast } = useToast()
  const { renewPage, turnOffPage } = useChurchVideoActions()
  const [asks, setAsks] = useState<'replace' | 'turnOff' | null>(null)

  const run = (action: typeof renewPage | typeof turnOffPage) => {
    setAsks(null)
    action.mutate(undefined, {
      onError: (error) =>
        showToast(
          t('secret.failed', { error: videoErrorText(error, t) }),
          'error',
        ),
    })
  }

  return (
    <>
      <section
        data-testid="secret-page-card"
        className="shrink-0 space-y-3 rounded-xl border border-line bg-panel p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-fg">
            <Lock
              size={16}
              strokeWidth={1.5}
              className="text-fg-label"
              aria-hidden
            />
            {t('secret.title')}
          </h2>
          <span className="flex items-center gap-1.5 text-xs text-fg-hint">
            <SettingsStatusDot tone={page ? 'ok' : 'off'} />
            {t(page ? 'secret.on' : 'secret.off')}
          </span>
        </div>
        {page ? (
          <>
            <AddressRow url={page.url} testId="secret-page-url">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setAsks('replace')}
                disabled={renewPage.isPending}
                data-testid="secret-page-replace"
              >
                {t('secret.replace')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="text-danger!"
                onClick={() => setAsks('turnOff')}
                disabled={turnOffPage.isPending}
                data-testid="secret-page-turn-off"
              >
                {t('secret.turnOff')}
              </Button>
            </AddressRow>
            <p className="text-xs text-fg-hint">{t('secret.onHint')}</p>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-prose flex-1 basis-60 text-sm text-fg-label">
              {t('secret.offHint')}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => run(renewPage)}
              disabled={renewPage.isPending}
              data-testid="secret-page-create"
            >
              {t('secret.create')}
            </Button>
          </div>
        )}
      </section>
      <ConfirmModal
        isOpen={asks === 'replace'}
        title={t('secret.replaceConfirm.title')}
        message={t('secret.replaceConfirm.message')}
        confirmLabel={t('secret.replaceConfirm.confirm')}
        onConfirm={() => run(renewPage)}
        onCancel={() => setAsks(null)}
        testId="secret-page-replace-confirm"
      />
      <ConfirmModal
        isOpen={asks === 'turnOff'}
        title={t('secret.turnOffConfirm.title')}
        message={t('secret.turnOffConfirm.message')}
        confirmLabel={t('secret.turnOffConfirm.confirm')}
        variant="danger"
        onConfirm={() => run(turnOffPage)}
        onCancel={() => setAsks(null)}
        testId="secret-page-turn-off-confirm"
      />
    </>
  )
}
