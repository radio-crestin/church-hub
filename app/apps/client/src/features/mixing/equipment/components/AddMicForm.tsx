import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { NativeSelect } from '~/ui/select'
import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'
import { enumOptions } from '../../people/utils/enumOptions'
import { EditorActions } from '../../stage/components/EditorActions'
import { StageField } from '../../stage/components/StageField'
import type { MicType, PolarPattern } from '../types'

const PURPOSES = ['stage', 'measurement'] as const
const MIC_TYPES: readonly MicType[] = [
  'dynamic',
  'condenser',
  'ribbon',
  'boundary',
]
const PATTERNS: readonly PolarPattern[] = [
  'cardioid',
  'supercardioid',
  'hypercardioid',
  'omni',
  'wide-cardioid',
  'figure-8',
  'shotgun',
]

interface AddMicFormProps {
  onAdded: (id: string) => void
  onClose: () => void
}

/** A mic the library doesn't have: its name, what it is for, its type and pattern. Its curve or calibration is imported after. */
export function AddMicForm({ onAdded, onClose }: AddMicFormProps) {
  const { t } = useTranslation('mixing')
  const add = useMixingToolAction<object, { profile: { id: string } }>(
    'equipment',
    'equipment_add_profile',
  )
  const [name, setName] = useState('')
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number]>('stage')
  const [micType, setMicType] = useState<MicType | ''>('')
  const [pattern, setPattern] = useState<PolarPattern | ''>('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    add.mutate(
      {
        kind: 'mic',
        name: name.trim(),
        purpose,
        ...(micType && { micType }),
        ...(pattern && { polarPatterns: [pattern] }),
      },
      { onSuccess: (result) => onAdded(result.profile.id) },
    )
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4"
      data-testid="mixing-equipment-add-form"
    >
      <h2 className="text-base font-semibold text-fg">
        {t('equipment.add.title')}
      </h2>
      <StageField
        id="equipment-name"
        label={t('equipment.add.name')}
        hint={t('equipment.add.nameHint')}
      >
        <Input
          id="equipment-name"
          value={name}
          placeholder={t('equipment.add.namePlaceholder')}
          onChange={(e) => setName(e.target.value)}
          className="max-md:h-11"
          data-testid="mixing-equipment-add-name"
        />
      </StageField>
      <div className="grid gap-3 sm:grid-cols-3">
        <StageField id="equipment-purpose" label={t('equipment.add.purpose')}>
          <NativeSelect
            id="equipment-purpose"
            testId="mixing-equipment-add-purpose"
            value={purpose}
            options={enumOptions(PURPOSES, (p) => t(`equipment.purposes.${p}`))}
            onChange={setPurpose}
          />
        </StageField>
        <StageField id="equipment-type" label={t('equipment.add.type')}>
          <NativeSelect
            id="equipment-type"
            value={micType}
            options={enumOptions(
              MIC_TYPES,
              (m) => t(`stage.micTypes.${m}`),
              t('people.notSet'),
            )}
            onChange={setMicType}
          />
        </StageField>
        <StageField id="equipment-pattern" label={t('equipment.add.pattern')}>
          <NativeSelect
            id="equipment-pattern"
            value={pattern}
            options={enumOptions(
              PATTERNS,
              (p) => t(`equipment.patterns.${p}`),
              t('people.notSet'),
            )}
            onChange={setPattern}
          />
        </StageField>
      </div>
      {add.error && (
        <p className="text-sm text-fg" role="alert">
          {add.error.message}
        </p>
      )}
      <EditorActions
        canEdit
        canSave={name.trim().length > 0}
        saving={add.isPending}
        onCancel={onClose}
        testId="mixing-equipment-add"
      />
    </form>
  )
}
