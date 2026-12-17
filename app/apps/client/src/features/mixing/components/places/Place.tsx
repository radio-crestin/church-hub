import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlaceShell } from '../workspace/PlaceShell'

/** The places whose tools come later, by their key in `places.*`. */
export type PlaceKey =
  | 'recordings'
  | 'rooms'
  | 'broadcast'
  | 'hostFx'
  | 'playbooks'
  | 'terminals'
  | 'phones'

interface PlaceProps {
  place: PlaceKey
  icon: LucideIcon
}

/** One place's shell, with its title, description and items from `places.<place>`. */
export function Place({ place, icon }: PlaceProps) {
  const { t } = useTranslation('mixing')
  const items = t(`places.${place}.items`, { returnObjects: true })
  return (
    <PlaceShell
      icon={icon}
      title={t(`places.${place}.title`)}
      description={t(`places.${place}.description`)}
      items={Array.isArray(items) ? items.map(String) : []}
      testId={`mixing-place-${place}`}
    />
  )
}
