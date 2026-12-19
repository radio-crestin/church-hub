import { useTranslation } from 'react-i18next'

import { LayoutList } from './LayoutList'
import type { ConsolePlan } from '../types'
import { channelProcessing } from '../utils/channelProcessing'

const head =
  'border-b border-line px-2 pb-1.5 text-left text-xs font-normal text-fg-hint'
const cell = 'px-2 py-1.5 align-top'

/** The layout the setup gives the console: each input's channel, who it is, how it starts; then the mixes, effects and groups. */
export function SetupLayout({ plan }: { plan: ConsolePlan }) {
  const { t } = useTranslation('mixing')
  return (
    <div
      className="flex flex-col gap-5"
      data-testid="mixing-console-setup-layout"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr>
              <th className={head}>{t('consoleSetup.columns.channel')}</th>
              <th className={head}>{t('consoleSetup.columns.name')}</th>
              <th className={head}>{t('consoleSetup.columns.who')}</th>
              <th className={head}>{t('consoleSetup.columns.starts')}</th>
            </tr>
          </thead>
          <tbody>
            {plan.channels.map((c) => (
              <tr
                key={c.channel}
                className="border-b border-line last:border-b-0"
              >
                <td className={`${cell} tabular-nums text-fg`}>
                  {c.channel}
                  {c.fromChannel !== c.channel && (
                    <span className="block text-xs text-fg-hint">
                      {t('consoleSetup.from', { channel: c.fromChannel })}
                    </span>
                  )}
                </td>
                <td className={cell}>
                  <span className="text-fg">{c.name}</span>
                  <span className="block text-xs text-fg-hint">
                    {t(`consoleSetup.roles.${c.role}`, {
                      defaultValue: c.role,
                    })}
                  </span>
                </td>
                <td className={`${cell} text-fg-label`}>
                  {c.performer ?? '—'}
                </td>
                <td className={`${cell} text-fg-label`}>
                  {c.kept?.length
                    ? t('consoleSetup.kept')
                    : channelProcessing(c, t) || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <LayoutList
        title={t('consoleSetup.buses')}
        items={plan.buses.map((b) => ({
          key: `bus-${b.bus}`,
          label: `${t('consoleSetup.bus', { number: b.bus })}${b.stereo ? '+' : ''}`,
          name: b.name,
          hint: [
            t(`consoleSetup.busKinds.${b.kind}`),
            b.monitor && b.monitor !== 'none'
              ? t(`consoleSetup.monitors.${b.monitor}`)
              : null,
            b.existing ? t('consoleSetup.wired') : null,
          ]
            .filter(Boolean)
            .join(' · '),
        }))}
      />
      <LayoutList
        title={t('consoleSetup.effects')}
        items={plan.fx.map((f) => ({
          key: `fx-${f.slot}`,
          label: `FX ${f.slot}`,
          name: f.name,
          hint: [
            f.type,
            f.use === 'kept' ? t('consoleSetup.kept') : null,
            f.use === 'spare' ? t('consoleSetup.spare') : null,
          ]
            .filter(Boolean)
            .join(' · '),
        }))}
      />
      <LayoutList
        title={t('consoleSetup.dcas')}
        items={plan.dcas.map((g) => ({
          key: `dca-${g.number}`,
          label: `DCA ${g.number}`,
          name: g.name,
          hint: g.members.join(', '),
        }))}
      />
    </div>
  )
}
