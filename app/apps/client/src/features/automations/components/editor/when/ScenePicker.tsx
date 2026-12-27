import { useTranslation } from 'react-i18next'

import { useOBSScenes } from '~/features/livestream/hooks'
import { Tile } from '../Tile'

interface ScenePickerProps {
  /** The scenes chosen, by their names in OBS. */
  chosen: string[]
  onChange: (scenes: string[]) => void
  /** Several can be chosen: any of them sets it off. */
  several: boolean
}

/** The church's scenes; one chosen before and gone since stays, to be taken out. */
export function ScenePicker({ chosen, onChange, several }: ScenePickerProps) {
  const { t } = useTranslation('automations')
  const { scenes, isLoading } = useOBSScenes()
  const known = scenes.map(({ obsSceneName, displayName }) => ({
    name: obsSceneName,
    label: displayName || obsSceneName,
  }))
  const gone = chosen
    .filter((name) => !known.some((scene) => scene.name === name))
    .map((name) => ({ name, label: name }))
  const all = [...known, ...gone]

  if (all.length === 0) {
    return isLoading ? null : (
      <p className="text-sm text-fg-hint">{t('editor.when.noScenes')}</p>
    )
  }

  const toggle = (name: string) => {
    if (!several) return onChange([name])
    onChange(
      chosen.includes(name)
        ? chosen.filter((other) => other !== name)
        : [...chosen, name],
    )
  }

  return (
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
      {all.map(({ name, label }) => (
        <Tile
          key={name}
          label={label}
          chosen={chosen.includes(name)}
          onClick={() => toggle(name)}
          testId={`automation-scene-${name}`}
        />
      ))}
    </div>
  )
}
