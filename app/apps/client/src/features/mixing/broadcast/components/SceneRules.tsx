import { Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select/NativeSelect'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useBroadcastAction } from '../hooks/useBroadcastAction'
import type { BroadcastConfig, Rules } from '../types'

/** OBS scene → profile: when OBS shows that scene, the mix puts that profile on (before what it hears). */
export function SceneRules({ config }: { config: BroadcastConfig }) {
  const { t } = useTranslation('mixing')
  const { canControl } = useMixingConsole()
  const set = useBroadcastAction<{ scenes: Rules['scenes'] }>(
    'broadcast_rules_set',
  )
  const sceneId = useId()
  const [scene, setScene] = useState('')
  const [profile, setProfile] = useState(config.profiles[0]?.name ?? '')
  const rules = Object.entries(config.rules.scenes)
  const remove = (name: string) => {
    const scenes = { ...config.rules.scenes }
    delete scenes[name]
    set.run({ scenes })
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-fg">
        {t('broadcast.profiles.scenes')}
      </h3>
      {rules.length === 0 && (
        <p className="text-sm text-fg-hint">
          {t('broadcast.profiles.noScenes')}
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {rules.map(([name, to]) => (
          <li
            key={name}
            className="flex min-h-11 items-center gap-2 rounded-lg bg-field pr-1 pl-3 text-sm"
          >
            <span className="min-w-0 flex-1 truncate text-fg">
              {t('broadcast.profiles.sceneRule', { scene: name, profile: to })}
            </span>
            {canControl && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('broadcast.profiles.removeScene', {
                  scene: name,
                })}
                onClick={() => remove(name)}
              >
                <Trash2 size={16} strokeWidth={1.5} />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canControl && config.profiles.length > 0 && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!scene.trim() || !profile) return
            set.run(
              { scenes: { ...config.rules.scenes, [scene.trim()]: profile } },
              () => setScene(''),
            )
          }}
        >
          <label
            htmlFor={sceneId}
            className="flex min-w-40 flex-1 flex-col gap-1"
          >
            <span className="text-xs font-medium text-fg-label">
              {t('broadcast.profiles.scene')}
            </span>
            <input
              id={sceneId}
              value={scene}
              onChange={(event) => setScene(event.target.value)}
              data-testid="broadcast-scene-name"
              className="h-9 w-full rounded-[10px] bg-field px-3 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
            />
          </label>
          <span className="flex min-w-40 flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-fg-label">
              {t('broadcast.profiles.profile')}
            </span>
            <NativeSelect
              id="broadcast-scene-profile"
              value={profile}
              options={config.profiles.map((p) => ({
                value: p.name,
                label: p.name,
              }))}
              onChange={setProfile}
            />
          </span>
          <Button type="submit" variant="secondary" disabled={!scene.trim()}>
            {t('broadcast.profiles.addScene')}
          </Button>
        </form>
      )}
    </section>
  )
}
