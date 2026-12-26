import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Checkbox } from '~/ui/checkbox'

interface ListedItemsFieldProps {
  label: string
  description: string
  verses: boolean
  songs: boolean
  onVersesChange: (checked: boolean) => void
  onSongsChange: (checked: boolean) => void
}

/** What the stream adds to one of the video's lists: Bible verses, songs. */
export function ListedItemsField({
  label,
  description,
  verses,
  songs,
  onVersesChange,
  onSongsChange,
}: ListedItemsFieldProps) {
  const { t } = useTranslation('livestream')
  const id = useId()

  return (
    // Not the fieldset's padding: it would part the legend from its hint.
    <div className="py-2">
      <fieldset aria-describedby={`${id}-hint`}>
        <legend className="text-sm font-medium text-fg">{label}</legend>
        <p id={`${id}-hint`} className="mt-0.5 text-xs text-fg-hint">
          {description}
        </p>
        <div className="mt-1 flex flex-wrap gap-x-6">
          <Checkbox
            id={`${id}-verses`}
            label={t('youtubeSettings.details.listedVerses')}
            checked={verses}
            onCheckedChange={onVersesChange}
            className="py-2"
          />
          <Checkbox
            id={`${id}-songs`}
            label={t('youtubeSettings.details.listedSongs')}
            checked={songs}
            onCheckedChange={onSongsChange}
            className="py-2"
          />
        </div>
      </fieldset>
    </div>
  )
}
