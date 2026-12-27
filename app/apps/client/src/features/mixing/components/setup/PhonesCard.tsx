import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'

function Row({
  title,
  detail,
  action,
}: {
  title: string
  detail: string
  action: ReactNode
}) {
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-field px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg">{title}</p>
        <p className="text-xs text-fg-hint">{detail}</p>
      </div>
      {action}
    </li>
  )
}

const LINK =
  'inline-flex min-h-11 items-center gap-1 self-start rounded-lg px-3 text-sm font-medium text-fg hover:bg-hover sm:min-h-8 sm:self-auto'

/**
 * Settings › Devices › Phones and tablets: a phone mixes through this computer
 * once it is paired (Settings › Phones, Church Hub's own pairing and remote
 * access), plays test tones from a link with no pairing at all, and hears a
 * mix in Monitor audio.
 */
export function PhonesCard() {
  const { t } = useTranslation('mixing')
  return (
    <SettingsSection
      title={t('phones.title')}
      description={t('phones.description')}
      testId="mixing-phones"
    >
      <ul className="flex flex-col gap-2">
        <Row
          title={t('phones.mix.title')}
          detail={t('phones.mix.detail')}
          action={
            <Link
              to="/settings/phones"
              className={LINK}
              data-testid="mixing-phones-pair"
            >
              {t('phones.mix.action')}
              <ChevronRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.5}
              />
            </Link>
          }
        />
        <Row
          title={t('phones.tones.title')}
          detail={t('phones.tones.detail')}
          action={
            <Link to="/mixing" search={{ view: 'rooms' }} className={LINK}>
              {t('phones.tones.action')}
              <ChevronRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.5}
              />
            </Link>
          }
        />
        <Row
          title={t('phones.listen.title')}
          detail={t('phones.listen.detail')}
          action={
            <Link
              to="/mixing"
              search={{ monitor: true }}
              className={LINK}
              data-testid="mixing-phones-listen"
            >
              {t('monitor.title')}
              <ChevronRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.5}
              />
            </Link>
          }
        />
      </ul>
    </SettingsSection>
  )
}
