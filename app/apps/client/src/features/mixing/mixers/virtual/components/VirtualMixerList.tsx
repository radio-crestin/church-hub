import { useTranslation } from 'react-i18next'

import { MixerRow } from '../../components/MixerRow'
import { useMixers } from '../../hooks/useMixers'

/** The virtual mixers there are, the ready-made one among them, to open: on the page with no console. */
export function VirtualMixerList() {
  const { t } = useTranslation('mixing')
  const { data: mixers = [] } = useMixers()
  const virtuals = mixers.filter((mixer) => mixer.kind === 'virtual')
  if (virtuals.length === 0) return null
  return (
    <ul
      aria-label={t('mixers.pickerLabel')}
      className="w-full max-w-sm rounded-xl border border-line p-1"
    >
      {virtuals.map((mixer) => (
        <li key={mixer.id}>
          <MixerRow
            mixer={mixer}
            isOpen={false}
            testId={`mixing-no-console-${mixer.id}`}
          />
        </li>
      ))}
    </ul>
  )
}
