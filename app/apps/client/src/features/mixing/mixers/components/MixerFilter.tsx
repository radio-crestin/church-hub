import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { NativeSelect } from '~/ui/select'
import { useMixers } from '../hooks/useMixers'

/** All mixers' changes. */
export const ALL_MIXERS = 'all'

interface MixerFilterProps {
  value: string
  onChange: (mixerId: string) => void
}

/** Which mixer's changes the Changes pane shows: all, one console, or the virtual mixer. Only once there are two consoles. */
export function MixerFilter({ value, onChange }: MixerFilterProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const { data: mixers = [] } = useMixers()
  const consoles = mixers.filter((mixer) => mixer.kind === 'console')
  if (consoles.length < 2) return null
  const options = [
    { value: ALL_MIXERS, label: t('mixers.filterAll') },
    ...mixers.map((mixer) => ({
      value: mixer.id,
      label:
        mixer.kind === 'virtual'
          ? t('sidebar:mixers.virtual')
          : `${t('sidebar:mixers.console')} · ${mixer.name ?? ''}`,
    })),
  ]
  return (
    <>
      <label htmlFor={id} className="text-xs text-fg-hint">
        {t('mixers.filterLabel')}
      </label>
      <div className="w-48">
        <NativeSelect
          id={id}
          value={value}
          options={options}
          onChange={onChange}
          testId="mixing-timeline-mixer"
        />
      </div>
    </>
  )
}
