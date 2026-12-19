import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MixerTag } from '../../mixers/components/MixerTag'
import type { MixerKind } from '../../types'
import { PlaceShell } from '../workspace/PlaceShell'

/** The places whose tools come later, by their key in `places.*`. */
export type PlaceKey = 'broadcast' | 'hostFx'

interface PlaceProps {
  place: PlaceKey
  icon: LucideIcon
  /** The mixer it belongs to, tagged beside its title. */
  mixer: MixerKind
}

/** One place's shell, with its title, description and items from `places.<place>`. */
export function Place({ place, icon, mixer }: PlaceProps) {
  const { t } = useTranslation('mixing')
  const items = t(`places.${place}.items`, { returnObjects: true })
  return (
    <PlaceShell
      icon={icon}
      title={
        <span className="flex flex-wrap items-center gap-2">
          {t(`places.${place}.title`)}
          <MixerTag kind={mixer} />
        </span>
      }
      description={t(`places.${place}.description`)}
      items={Array.isArray(items) ? items.map(String) : []}
      testId={`mixing-place-${place}`}
    />
  )
}
