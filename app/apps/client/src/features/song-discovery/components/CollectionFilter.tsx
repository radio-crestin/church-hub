import { useTranslation } from 'react-i18next'

import { MultiSelectCombobox } from '~/ui/combobox'
import type { Collection } from '../utils/collections'

interface CollectionFilterProps {
  collections: Collection[]
  /** The chosen collections' keys; none: every song. */
  value: string[]
  onChange: (keys: string[]) => void
}

/** Leaves in the list only the songs of the chosen books and themes. */
export function CollectionFilter({
  collections,
  value,
  onChange,
}: CollectionFilterProps) {
  const { t } = useTranslation('songDiscovery')
  return (
    <MultiSelectCombobox
      options={collections.map(({ key, kind, name, count }) => ({
        value: key,
        label: `${kind === 'other' ? t('collections.other') : name} (${count.toLocaleString()})`,
      }))}
      value={value}
      onChange={(keys) => onChange(keys.map(String))}
      placeholder={t('collections.all')}
      allOptionLabel={t('collections.all')}
    />
  )
}
