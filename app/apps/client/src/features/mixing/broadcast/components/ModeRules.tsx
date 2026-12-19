import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select/NativeSelect'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastConfig, Rules } from '../types'

const MODES = ['speech', 'song', 'prayer'] as const

/** What the mix hears (speech, a song, a prayer) → the profile it puts on; none keeps the one on. */
export function ModeRules({ config }: { config: BroadcastConfig }) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const set = useBroadcastAction<{ modes: Rules['modes'] }>(
    'broadcast_rules_set',
  )
  const options = [
    { value: '', label: t('broadcast.profiles.keep') },
    ...config.profiles.map((p) => ({ value: p.name, label: p.name })),
  ]
  const change = (mode: (typeof MODES)[number], profile: string) => {
    const modes = { ...config.rules.modes }
    if (profile) modes[mode] = profile
    else delete modes[mode]
    set.run({ modes })
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-fg">
        {t('broadcast.profiles.modes')}
      </h3>
      <div className="grid grid-cols-[minmax(6rem,auto)_1fr] items-center gap-x-3 gap-y-2">
        {MODES.map((mode) => (
          <label key={mode} className="contents">
            <span className="text-sm text-fg-label">
              {t(`broadcast.profiles.mode.${mode}`)}
            </span>
            <NativeSelect
              id={`broadcast-mode-${mode}`}
              value={config.rules.modes[mode] ?? ''}
              options={options}
              disabled={!canControl}
              onChange={(profile) => change(mode, profile)}
              testId={`broadcast-mode-${mode}`}
            />
          </label>
        ))}
      </div>
    </section>
  )
}
