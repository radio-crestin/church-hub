import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { DiffRow } from '../../components/changes/DiffRow'
import { useMixState } from '../../hooks/useMixState'
import type { ConfigurationSwitch } from '../types'
import { configurationName } from '../utils/configurationName'

/** Rows of what changes shown before "and N more". */
const SHOWN = 8

interface SwitchPreviewModalProps {
  preview: ConfigurationSwitch | null
  isLoading: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * What a switch to a configuration changes, before it does: on the console,
 * the parameters that differ from now (one Undo takes them all back); on the
 * virtual mixer, its sections. The button names where it applies.
 */
export function SwitchPreviewModal({
  preview,
  isLoading,
  onConfirm,
  onCancel,
}: SwitchPreviewModalProps) {
  const { t } = useTranslation('mixing')
  const { data: mix } = useMixState(preview?.mixer.kind === 'console')
  if (!preview) return null
  const { mixer, configuration, planned, sections } = preview
  const onConsole = mixer.kind === 'console'
  const count = onConsole ? planned.length : sections.length
  const message =
    count === 0
      ? t('mixers.previewSame')
      : onConsole
        ? t('mixers.previewConsole', { count, name: mixer.name })
        : t('mixers.previewVirtual', {
            sections: sections
              .map((key) => t(`mixers.sections.${key}`))
              .join(', '),
          })
  return (
    <ConfirmModal
      isOpen
      title={t('mixers.previewTitle', {
        name: configurationName(configuration, t),
      })}
      message={message}
      confirmLabel={
        count === 0
          ? t('mixers.choose')
          : onConsole
            ? t('mixers.applyConsole')
            : t('mixers.applyVirtual')
      }
      onConfirm={onConfirm}
      onCancel={onCancel}
      isLoading={isLoading}
      testId="mixer-switch-preview"
    >
      {onConsole && planned.length > 0 && (
        <ul className="max-h-64 overflow-y-auto">
          {planned.slice(0, SHOWN).map((entry) => (
            <DiffRow
              key={`${JSON.stringify(entry.target)}:${entry.param}`}
              entry={entry}
              mix={mix}
              selected={false}
              onSelect={null}
            />
          ))}
          {planned.length > SHOWN && (
            <li className="px-1 pt-1 text-xs text-fg-hint">
              {t('mixers.previewMore', { count: planned.length - SHOWN })}
            </li>
          )}
        </ul>
      )}
    </ConfirmModal>
  )
}
