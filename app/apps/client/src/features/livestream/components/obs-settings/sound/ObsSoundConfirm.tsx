import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import type { ObsSound, ObsSoundSource } from '../../../hooks/useObsSound'

interface ObsSoundConfirmProps {
  source: ObsSoundSource
  own: NonNullable<ObsSound['own']>
  /** What OBS plays now. */
  from: ObsSoundSource | null
  onConfirm: () => void
  onCancel: () => void
}

/** The first change of the sound in an OBS already in use: what is added, muted and hidden there, before it is. */
export function ObsSoundConfirm({
  source,
  own,
  from,
  onConfirm,
  onCancel,
}: ObsSoundConfirmProps) {
  const { t } = useTranslation('livestream')
  const say = (key: string, params?: Record<string, string>) =>
    t(`obsSettings.sound.confirm.${key}`, params)
  const muted = own
    .filter(({ mixer }) => source === 'church-hub' || !mixer)
    .map(({ name }) => name)
  const lines = [
    source === 'church-hub' && say('addsMix'),
    source === 'mixer' && say('usesMixer'),
    muted.length > 0 && say('mutes', { names: muted.join(', ') }),
    from === 'ai-mixing' && say('hidesAiMixing'),
  ].filter((line) => line !== false)
  return (
    <ConfirmModal
      isOpen
      title={say('title')}
      message={say('message')}
      confirmLabel={say('confirm')}
      cancelLabel={say('cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testId="obs-sound-confirm"
    >
      <ul className="list-disc space-y-1 pl-5 text-sm text-fg-body marker:text-fg-hint">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </ConfirmModal>
  )
}
