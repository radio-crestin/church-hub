import { Loader2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useQRCode } from '~/features/users/hooks'
import { Button } from '~/ui/button/Button'
import { Checkbox } from '~/ui/checkbox'
import { NativeSelect } from '~/ui/select'
import { useToast } from '~/ui/toast'
import { createLogger } from '~/utils/logger'
import { SharedScreenLinkRow } from './SharedScreenLinkRow'
import { SharedScreenUrl } from './SharedScreenUrl'
import { useSharedScreens } from '../hooks/useSharedScreens'

const logger = createLogger('shared-screens')

/** How long a new link works, in hours; 'never': until revoked. */
const EXPIRY_CHOICES = ['3', '24', '168', 'never'] as const
type ExpiryChoice = (typeof EXPIRY_CHOICES)[number]

interface ScreenChoice {
  screens: readonly { id: number; name: string }[]
  onChange: (screenId: number) => void
}

interface ShareScreenModalProps {
  screenId: number
  screenName: string
  /** Lets the operator pick which screen to share (the Control Room). */
  screenChoice?: ScreenChoice
  onClose: () => void
}

/**
 * "Share live" (T-3028): links anyone watches this screen live with, on a
 * phone or laptop, in step with the projector: a QR code for the newest,
 * and every link that stands with how many watch it, to copy or revoke.
 */
export function ShareScreenModal({
  screenId,
  screenName,
  screenChoice,
  onClose,
}: ShareScreenModalProps) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const expiryId = useId()
  const screenFieldId = useId()
  const { links, share, unshare } = useSharedScreens(screenId)
  const [expiry, setExpiry] = useState<ExpiryChoice>('never')
  const [followHidden, setFollowHidden] = useState(true)
  const newest = links.data?.[0] ?? null
  const { qrDataUrl } = useQRCode(newest?.url ?? null)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const create = async () => {
    try {
      await share.mutateAsync({
        expiresInHours: expiry === 'never' ? null : Number(expiry),
        followHidden,
      })
    } catch (error) {
      logger.error('Shared screen link not made', error)
      showToast(t('sections.screens.share.createError'), 'error')
    }
  }

  const revoke = async (id: string) => {
    try {
      await unshare.mutateAsync(id)
      showToast(t('sections.screens.share.revoked'), 'success')
    } catch (error) {
      logger.error('Shared screen link not revoked', error)
      showToast(t('sections.screens.share.revokeError'), 'error')
    }
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="share-screen-modal"
      aria-labelledby="share-screen-title"
      className="fixed inset-0 m-auto p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onClose={onClose}
    >
      <div className="p-5 flex flex-col gap-4">
        <div>
          <h2
            id="share-screen-title"
            className="text-base font-semibold text-fg"
          >
            {t('sections.screens.share.title', { name: screenName })}
          </h2>
          <p className="mt-1 text-sm text-fg-label">
            {t('sections.screens.share.description')}
          </p>
        </div>

        <div className="flex flex-col gap-3">
          {screenChoice && screenChoice.screens.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={screenFieldId} className="text-sm text-fg-label">
                {t('sections.screens.share.screen')}
              </label>
              <NativeSelect
                id={screenFieldId}
                value={String(screenId)}
                testId="share-screen-choice"
                options={screenChoice.screens.map((screen) => ({
                  value: String(screen.id),
                  label: screen.name,
                }))}
                onChange={(value) => screenChoice.onChange(Number(value))}
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={expiryId} className="text-sm text-fg-label">
              {t('sections.screens.share.expiry')}
            </label>
            <NativeSelect
              id={expiryId}
              value={expiry}
              testId="share-screen-expiry"
              options={EXPIRY_CHOICES.map((value) => ({
                value,
                label: t(`sections.screens.share.expiryChoice.${value}`),
              }))}
              onChange={setExpiry}
            />
          </div>
          <Checkbox
            checked={followHidden}
            onCheckedChange={setFollowHidden}
            label={t('sections.screens.share.followHidden')}
          />
          <Button
            onClick={create}
            disabled={share.isPending}
            data-testid="share-screen-create"
          >
            {share.isPending && (
              <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
            )}
            {t('sections.screens.share.create')}
          </Button>
        </div>

        {newest && (
          <div className="flex flex-col gap-3 pt-4 border-t border-line">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt={t('sections.screens.share.qrAlt')}
                className="self-center w-48 h-48 rounded-lg bg-white"
              />
            )}
            <SharedScreenUrl url={newest.url} />
          </div>
        )}

        <section
          aria-labelledby="share-screen-links"
          className="flex flex-col gap-2 pt-4 border-t border-line"
        >
          <h3 id="share-screen-links" className="text-sm font-medium text-fg">
            {t('sections.screens.share.active')}
          </h3>
          {links.data?.length === 0 && (
            <p className="text-sm text-fg-hint">
              {t('sections.screens.share.none')}
            </p>
          )}
          <ul className="flex flex-col gap-1" data-testid="share-screen-links">
            {links.data?.map((link) => (
              <SharedScreenLinkRow
                key={link.id}
                link={link}
                revoking={unshare.isPending && unshare.variables === link.id}
                onRevoke={() => revoke(link.id)}
              />
            ))}
          </ul>
        </section>

        <div className="flex justify-end pt-3 border-t border-line">
          <Button onClick={onClose}>{t('common:buttons.done')}</Button>
        </div>
      </div>
    </dialog>
  )
}
