import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastConfig, BroadcastStatus, Profile } from '../types'

interface ProfilesListProps {
  config: BroadcastConfig
  status: BroadcastStatus | undefined
}

/** The saved profiles, each with what it puts on air and a remove; and saving the channels on air now as a new one. */
export function ProfilesList({ config, status }: ProfilesListProps) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const save = useBroadcastAction<{ profile: Profile; remove?: boolean }>(
    'broadcast_profile_save',
  )
  const nameId = useId()
  const [name, setName] = useState('')
  const saveNow = () => {
    const profile: Profile = {
      name: name.trim(),
      channels: config.channels.map((channel, i) => ({
        name: channel.name,
        on: status?.channels?.[i]?.onAir ?? channel.follow !== 'alwaysOff',
      })),
      inserts: [],
    }
    save.run({ profile }, () => setName(''))
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-fg">
        {t('broadcast.profiles.saved')}
      </h3>
      {config.profiles.length === 0 && (
        <p className="text-sm text-fg-hint">{t('broadcast.profiles.none')}</p>
      )}
      <ul className="flex flex-col gap-1">
        {config.profiles.map((profile) => (
          <li
            key={profile.name}
            data-testid={`broadcast-profile-row-${profile.name}`}
            className="flex min-h-11 items-center gap-3 rounded-lg bg-field pr-1 pl-3"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-fg">
                {profile.name}
              </span>
              <span className="block truncate text-xs text-fg-hint">
                {profile.channels
                  .filter((c) => c.on)
                  .map((c) => c.name)
                  .join(', ') || t('broadcast.profiles.allOff')}
              </span>
            </span>
            {canControl && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('broadcast.profiles.remove', {
                  name: profile.name,
                })}
                onClick={() => save.run({ profile, remove: true })}
              >
                <Trash2 size={16} strokeWidth={1.5} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canControl && (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim()) saveNow()
          }}
        >
          <label
            htmlFor={nameId}
            className="flex min-w-0 flex-1 flex-col gap-1"
          >
            <span className="text-xs font-medium text-fg-label">
              {t('broadcast.profiles.name')}
            </span>
            <input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('broadcast.profiles.namePlaceholder')}
              data-testid="broadcast-profile-name"
              className="h-9 w-full rounded-[10px] bg-field px-3 text-sm text-fg placeholder:text-fg-hint focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
            />
          </label>
          <Button
            type="submit"
            variant="secondary"
            disabled={!name.trim() || save.isPending}
            data-testid="broadcast-profile-save"
          >
            {t('broadcast.profiles.save')}
          </Button>
        </form>
      )}
    </section>
  )
}
