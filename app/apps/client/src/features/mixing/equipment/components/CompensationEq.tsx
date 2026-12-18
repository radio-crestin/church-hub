import { useTranslation } from 'react-i18next'

import type { EqBand } from '../types'
import { dbText } from '../utils/dbText'
import { hzText } from '../utils/hzText'

/** The starting EQ that evens the mic out: half of each bump and dip, at most 6 dB, as rows. */
export function CompensationEq({ bands }: { bands: EqBand[] }) {
  const { t } = useTranslation('mixing')
  return (
    <section
      className="flex flex-col gap-2"
      data-testid="mixing-equipment-compensation"
    >
      <h4 className="text-sm font-medium text-fg">{t('equipment.eq.title')}</h4>
      {bands.length === 0 ? (
        <p className="text-xs text-fg-hint">{t('equipment.eq.flat')}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-fg-hint">
              <th className="pb-1.5 font-normal">{t('equipment.eq.band')}</th>
              <th className="pb-1.5 font-normal">{t('equipment.eq.freq')}</th>
              <th className="pb-1.5 font-normal">{t('equipment.eq.gain')}</th>
              <th className="pb-1.5 font-normal">Q</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {bands.map((band) => (
              <tr
                key={`${band.type}-${band.hz}`}
                className="border-b border-line last:border-b-0"
              >
                <td className="py-1.5 text-fg">
                  {t(`equipment.eq.types.${band.type}`)}
                </td>
                <td className="py-1.5 text-fg-label">{hzText(band.hz)}</td>
                <td className="py-1.5 text-fg-label">
                  {band.gainDb === undefined ? '' : dbText(band.gainDb)}
                </td>
                <td className="py-1.5 text-fg-label">{band.q ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-xs text-fg-hint">{t('equipment.eq.hint')}</p>
    </section>
  )
}
