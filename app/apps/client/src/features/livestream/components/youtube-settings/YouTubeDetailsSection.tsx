import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { HeldBackHint } from '~/features/automations/components/HeldBackHint'
import { YOUTUBE_TEXT } from '~/features/automations/constants'
import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Input } from '~/ui/input'
import { Select } from '~/ui/select'
import { ListedItemsField } from './ListedItemsField'
import type { SetSetting, YouTubeSettingsDraft } from './useYouTubeSettingsForm'
import { useVideoCategories } from '../../hooks'
import { SettingField } from '../settings-page/SettingField'
import { SettingFieldRow } from '../settings-page/SettingFieldRow'

interface YouTubeDetailsSectionProps {
  draft: YouTubeSettingsDraft
  set: SetSetting
}

/** What viewers read: title, description, what the stream adds to it, category, tags. */
export function YouTubeDetailsSection({
  draft,
  set,
}: YouTubeDetailsSectionProps) {
  const { t, i18n } = useTranslation('livestream')
  const { categories } = useVideoCategories(i18n.language.slice(0, 2))

  return (
    <SettingsSection
      title={t('youtubeSettings.details.title')}
      description={t('youtubeSettings.details.description')}
      icon={FileText}
      testId="youtube-settings-details"
    >
      <SettingField
        label={t('youtubeSettings.details.streamTitle')}
        description={t('youtubeSettings.details.streamTitleHint')}
      >
        {(id) => (
          <Input
            id={id}
            data-testid="youtube-title"
            value={draft.titleTemplate}
            maxLength={100}
            onChange={(e) => set('titleTemplate', e.target.value)}
          />
        )}
      </SettingField>
      <SettingField
        label={t('youtubeSettings.details.streamDescription')}
        description={t('youtubeSettings.details.streamDescriptionHint')}
      >
        {(id) => (
          <textarea
            id={id}
            data-testid="youtube-description"
            rows={4}
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            className="w-full rounded-[10px] bg-field px-3 py-2 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus"
          />
        )}
      </SettingField>
      <SettingFieldRow>
        <ListedItemsField
          label={t('youtubeSettings.details.listedInDescription')}
          description={t('youtubeSettings.details.listedInDescriptionHint')}
          verses={draft.descriptionVerses}
          songs={draft.descriptionSongs}
          onVersesChange={(checked) => set('descriptionVerses', checked)}
          onSongsChange={(checked) => set('descriptionSongs', checked)}
        />
        <ListedItemsField
          label={t('youtubeSettings.details.listedInTimeline')}
          description={t('youtubeSettings.details.listedInTimelineHint')}
          verses={draft.timelineVerses}
          songs={draft.timelineSongs}
          onVersesChange={(checked) => set('timelineVerses', checked)}
          onSongsChange={(checked) => set('timelineSongs', checked)}
        />
      </SettingFieldRow>
      <HeldBackHint keys={[YOUTUBE_TEXT]} />
      <SettingFieldRow>
        <SettingField
          label={t('youtubeSettings.details.category')}
          description={t('youtubeSettings.details.categoryHint')}
        >
          {() => (
            <Select
              testId="youtube-category"
              options={categories.map((category) => ({
                value: category.id,
                label: category.title,
              }))}
              value={draft.categoryId ?? null}
              onChange={(value) =>
                set('categoryId', value ? String(value) : undefined)
              }
              placeholder={t('youtubeSettings.details.categoryPlaceholder')}
              onClear={() => set('categoryId', undefined)}
            />
          )}
        </SettingField>
        <SettingField
          label={t('youtubeSettings.details.tags')}
          description={t('youtubeSettings.details.tagsHint')}
        >
          {(id) => (
            <Input
              id={id}
              data-testid="youtube-tags"
              defaultValue={draft.tags.join(', ')}
              key={draft.tags.join(',')}
              onBlur={(e) =>
                set(
                  'tags',
                  e.target.value
                    .split(',')
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                )
              }
            />
          )}
        </SettingField>
      </SettingFieldRow>
    </SettingsSection>
  )
}
