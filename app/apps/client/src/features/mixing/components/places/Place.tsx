import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PlaceShell } from '../workspace/PlaceShell'

/** The places whose tools come later, by their key in `places.*`. */
export type PlaceKey =
  | 'recordings'
  | 'rooms'
  | 'broadcast'
  | 'hostFx'
  | 'terminals'
  | 'phones'

interface PlaceProps {
  place: PlaceKey
  icon: LucideIcon
  /** False where the page around it already names it (Settings › Terminals). */
  titled?: boolean
}

/** One place's shell, with its title, description and items from `places.<place>`. */
export function Place({ place, icon, titled = true }: PlaceProps) {
  const { t } = useTranslation('mixing')
  const items = t(`places.${place}.items`, { returnObjects: true })
  return (
    <PlaceShell
      icon={icon}
      title={titled ? t(`places.${place}.title`) : undefined}
      description={titled ? t(`places.${place}.description`) : undefined}
      items={Array.isArray(items) ? items.map(String) : []}
      testId={`mixing-place-${place}`}
    />
  )
}
