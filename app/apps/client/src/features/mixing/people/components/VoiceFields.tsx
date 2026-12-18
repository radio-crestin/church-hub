import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { ProblemChips } from './ProblemChips'
import { StageField } from '../../stage/components/StageField'
import {
  LOUDNESS,
  MIC_DISTANCES,
  VOICE_TYPES,
  type VoiceProfile,
} from '../types'
import { enumOptions } from '../utils/enumOptions'

interface VoiceFieldsProps {
  value: VoiceProfile
  onChange: (patch: Partial<VoiceProfile>) => void
  disabled: boolean
}

/** A performer's voice: range, how loud, what to watch for and how they hold the mic. */
export function VoiceFields({ value, onChange, disabled }: VoiceFieldsProps) {
  const { t } = useTranslation('mixing')
  const notSet = t('people.notSet')
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-2 text-sm font-medium text-fg">
        {t('people.voice.title')}
      </legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <StageField id="people-voice-type" label={t('people.voice.type')}>
          <NativeSelect
            id="people-voice-type"
            testId="mixing-people-voice-type"
            value={value.type ?? ''}
            disabled={disabled}
            options={enumOptions(
              VOICE_TYPES,
              (v) => t(`people.voiceTypes.${v}`),
              notSet,
            )}
            onChange={(type) => onChange({ type: type || undefined })}
          />
        </StageField>
        <StageField id="people-voice-level" label={t('people.voice.level')}>
          <NativeSelect
            id="people-voice-level"
            testId="mixing-people-voice-level"
            value={value.level ?? ''}
            disabled={disabled}
            options={enumOptions(
              LOUDNESS,
              (v) => t(`people.levels.${v}`),
              notSet,
            )}
            onChange={(level) => onChange({ level: level || undefined })}
          />
        </StageField>
        <StageField
          id="people-voice-distance"
          label={t('people.voice.distance')}
        >
          <NativeSelect
            id="people-voice-distance"
            value={value.micDistance ?? ''}
            disabled={disabled}
            options={enumOptions(
              MIC_DISTANCES,
              (v) => t(`people.distances.${v}`),
              notSet,
            )}
            onChange={(micDistance) =>
              onChange({ micDistance: micDistance || undefined })
            }
          />
        </StageField>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm text-fg-label">
          {t('people.voice.problems')}
        </span>
        <ProblemChips
          value={value.problems ?? []}
          disabled={disabled}
          onChange={(problems) => onChange({ problems })}
        />
      </div>
      <StageField
        id="people-voice-problem-notes"
        label={t('people.voice.problemNotes')}
      >
        <Input
          id="people-voice-problem-notes"
          value={value.problemNotes ?? ''}
          placeholder={t('people.voice.problemNotesPlaceholder')}
          disabled={disabled}
          onChange={(e) => onChange({ problemNotes: e.target.value })}
          className="max-md:h-11"
        />
      </StageField>
      <StageField
        id="people-voice-technique"
        label={t('people.voice.technique')}
      >
        <Input
          id="people-voice-technique"
          value={value.techniqueNotes ?? ''}
          placeholder={t('people.voice.techniquePlaceholder')}
          disabled={disabled}
          onChange={(e) => onChange({ techniqueNotes: e.target.value })}
          className="max-md:h-11"
        />
      </StageField>
      <label className="flex min-h-11 items-center gap-2 text-sm text-fg-label md:min-h-8">
        <input
          type="checkbox"
          checked={value.movesAround ?? false}
          disabled={disabled}
          onChange={(e) => onChange({ movesAround: e.target.checked })}
          className="h-4 w-4 accent-[var(--color-primary)]"
        />
        {t('people.voice.movesAround')}
      </label>
    </fieldset>
  )
}
