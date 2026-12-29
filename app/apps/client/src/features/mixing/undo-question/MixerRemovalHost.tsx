import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import {
  askMixerRemoval,
  type MixerRemovalQuestion,
  useMixerRemovalQuestion,
} from './mixerRemovalQuestion'

function MixerRemovalModal({ name, onConfirm }: MixerRemovalQuestion) {
  const { t } = useTranslation('mixing')
  return (
    <ConfirmModal
      isOpen
      variant="danger"
      title={t('changes.removesMixer.title', {
        name: name || t('mixers.virtual'),
      })}
      message={t('changes.removesMixer.message')}
      confirmLabel={t('changes.removesMixer.confirm')}
      cancelLabel={t('changes.removesMixer.keep')}
      onCancel={() => askMixerRemoval(null)}
      onConfirm={() => {
        askMixerRemoval(null)
        onConfirm()
      }}
      testId="mixing-undo-removes-mixer"
    />
  )
}

/** The question before an undo removes a mixer: Undo is in the Mixer, in Settings and in toasts, so it is asked over whatever is open. */
export function MixerRemovalHost() {
  const question = useMixerRemovalQuestion()
  return question && <MixerRemovalModal {...question} />
}
