import { useTranslation } from 'react-i18next'

import { formatHz } from '../../acoustics/formatHz'
import type { RingOutNotch } from '../../ringout/types'

/** A run's notches, low to high: frequency, depth, Q and the EQ band each sits in. */
export function NotchTable({ notches }: { notches: RingOutNotch[] }) {
  const { t, i18n } = useTranslation('mixing')
  if (notches.length === 0) {
    return (
      <p className="text-sm text-fg-hint">{t('rooms.ringout.notches.none')}</p>
    )
  }
  const head = 'py-1.5 pr-4 text-left text-xs font-medium text-fg-hint'
  const cell = 'py-1.5 pr-4 text-sm text-fg tabular-nums'
  return (
    <table className="w-full max-w-md" data-testid="room-ringout-notches">
      <thead>
        <tr className="border-b border-line">
          <th className={head}>{t('rooms.ringout.notches.frequency')}</th>
          <th className={head}>{t('rooms.ringout.notches.depth')}</th>
          <th className={head}>{t('rooms.ringout.notches.q')}</th>
          <th className={head}>{t('rooms.ringout.notches.band')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {[...notches]
          .sort((a, b) => a.hz - b.hz)
          .map((notch) => (
            <tr key={notch.band ?? notch.hz} data-testid="room-ringout-notch">
              <td className={cell}>{formatHz(notch.hz, i18n.language)}</td>
              <td className={cell}>
                {t('rooms.ringout.db', { db: notch.gainDb })}
              </td>
              <td className={cell}>{t('rooms.ringout.q', { q: notch.q })}</td>
              <td className={cell}>{notch.band ?? '–'}</td>
            </tr>
          ))}
      </tbody>
    </table>
  )
}
