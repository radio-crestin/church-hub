import { useTranslation } from 'react-i18next'

import { signInUrlOf } from '~/features/public-app/service/signInPaths'
import { SettingsSection } from '~/features/settings'
import { OutlineLink } from './OutlineLink'
import type { AccountChurch } from '../service/accountChurch'
import { placeOf } from '../utils/placeOf'

/**
 * The account's other churches, read-only: each opens on the web, at its
 * page once named (else the web app's sign-in lists it). This app stays
 * with its own church.
 */
export function OtherChurchesSection({
  churches,
  webRoot,
}: {
  churches: AccountChurch[]
  webRoot: string
}) {
  const { t, i18n } = useTranslation('settings')
  const key = 'sections.cloudDetails.otherChurches'
  if (churches.length === 0) return null

  return (
    <SettingsSection
      title={t(`${key}.title`)}
      description={t(`${key}.description`)}
      testId="cloud-other-churches"
    >
      <ul className="divide-y divide-line rounded-lg border border-line">
        {churches.map((church) => {
          const meta = [
            placeOf(church.city, church.country, i18n.language),
            church.isOwner && t(`${key}.owner`),
          ].filter(Boolean)
          return (
            <li
              key={church.churchId}
              className="flex min-h-12 flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              data-testid="cloud-other-church"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">
                  {church.name}
                </p>
                {meta.length > 0 && (
                  <p className="truncate text-xs text-fg-hint">
                    {meta.join(' · ')}
                  </p>
                )}
              </div>
              <OutlineLink
                href={
                  church.slug
                    ? `${webRoot}/${church.slug}`
                    : signInUrlOf(webRoot)
                }
                testId="cloud-other-church-open"
              >
                {t(`${key}.open`)}
              </OutlineLink>
            </li>
          )
        })}
      </ul>
    </SettingsSection>
  )
}
