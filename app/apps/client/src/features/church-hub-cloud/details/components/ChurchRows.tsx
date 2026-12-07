import { useTranslation } from 'react-i18next'

import { DetailRow } from './DetailRow'
import { placeOf } from '../utils/placeOf'

export interface CloudChurchFacts {
  name: string
  /** Its page on the web app, once named. */
  pageUrl: string | null
  city: string | null
  /** ISO 3166-1 alpha-2. */
  country: string | null
}

/** The church's name, its page on the web, and where it is. */
export function ChurchRows({ church }: { church: CloudChurchFacts }) {
  const { t, i18n } = useTranslation('settings')
  const key = 'sections.cloudDetails'
  const place = placeOf(church.city, church.country, i18n.language)

  return (
    <>
      <DetailRow label={t(`${key}.church`)} testId="cloud-details-church">
        {church.name}
      </DetailRow>
      {church.pageUrl && (
        <DetailRow label={t(`${key}.page`)}>
          <a
            href={church.pageUrl}
            target="_blank"
            rel="noreferrer"
            className="break-all underline decoration-line underline-offset-2 hover:decoration-fg"
            data-testid="cloud-details-page"
          >
            {church.pageUrl}
          </a>
        </DetailRow>
      )}
      {place && (
        <DetailRow label={t(`${key}.place`)} testId="cloud-details-place">
          {place}
        </DetailRow>
      )}
    </>
  )
}
