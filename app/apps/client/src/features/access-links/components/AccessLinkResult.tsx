import { useTranslation } from 'react-i18next'

import { LanLinkGate } from '~/features/lan-access'
import { LinkWithQr } from '~/features/shared-screens'
import type { AccessLinkInfo } from '../types'

/**
 * The link just made: its QR code and address to copy (not to open here,
 * which would sign this browser in as the user), and who it lets in.
 */
export function AccessLinkResult({ link }: { link: AccessLinkInfo }) {
  const { t } = useTranslation('settings')
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-body" data-testid="access-link-hint">
        {t('sections.sharing.access.linkHint', { name: link.userName })}{' '}
        {t(`sections.sharing.access.reach.${link.kind}`)}
      </p>
      <LanLinkGate active={link.kind === 'network'}>
        <LinkWithQr
          url={link.url}
          label={t('sections.sharing.access.linkLabel')}
          qrAlt={t('sections.sharing.access.qrAlt')}
          testId="access-link-url"
          canOpen={false}
        />
      </LanLinkGate>
    </div>
  )
}
