import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select/NativeSelect'
import { Switch } from '~/ui/switch/Switch'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastConfig, DetectConfig } from '../types'

type Role = 'speech' | 'team' | 'room' | ''
const ROLES: Role[] = ['', 'speech', 'team', 'room']

/** Whether the mix listens for speech, songs and prayer, and whose each channel is: the preacher's, the team's, the room's. */
export function DetectRoles({ config }: { config: BroadcastConfig }) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const set = useBroadcastAction<{ detect: Partial<DetectConfig> }>(
    'broadcast_rules_set',
  )
  const { detect } = config
  const roleOf = (name: string): Role =>
    detect.speech.includes(name)
      ? 'speech'
      : detect.team.includes(name)
        ? 'team'
        : detect.room.includes(name)
          ? 'room'
          : ''
  const setRole = (name: string, role: Role) => {
    const without = (list: string[]) => list.filter((n) => n !== name)
    const next = {
      speech: without(detect.speech),
      team: without(detect.team),
      room: without(detect.room),
    }
    if (role) next[role].push(name)
    set.run({ detect: next })
  }
  return (
    <section className="flex flex-col gap-2">
      <span className="flex min-h-11 items-center justify-between gap-3">
        <h3
          id="broadcast-detect-label"
          className="text-sm font-semibold text-fg"
        >
          {t('broadcast.profiles.detect')}
        </h3>
        <Switch
          checked={detect.enabled}
          disabled={!canControl}
          onCheckedChange={(enabled) => set.run({ detect: { enabled } })}
          aria-labelledby="broadcast-detect-label"
          data-testid="broadcast-detect"
        />
      </span>
      <p className="text-sm text-fg-hint">
        {t('broadcast.profiles.detectHint')}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {config.channels.map((channel) => (
          <label
            key={channel.name}
            className="flex items-center justify-between gap-3"
          >
            <span className="min-w-0 truncate text-sm text-fg">
              {channel.name}
            </span>
            <span className="w-36 shrink-0">
              <NativeSelect
                id={`broadcast-role-${channel.name}`}
                value={roleOf(channel.name)}
                options={ROLES.map((role) => ({
                  value: role,
                  label: t(`broadcast.profiles.roles.${role || 'none'}`),
                }))}
                disabled={!canControl}
                onChange={(role) => setRole(channel.name, role)}
              />
            </span>
          </label>
        ))}
      </div>
    </section>
  )
}
