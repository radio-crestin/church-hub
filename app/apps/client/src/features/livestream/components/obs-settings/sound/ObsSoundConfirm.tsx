import { Cable, EyeOff, type LucideIcon, Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import type { ObsSound, ObsSoundSource } from '../../../hooks/useObsSound'

interface ObsSoundConfirmProps {
  source: ObsSoundSource
  /** null: its other sounds are muted already. */
  own: ObsSound['own']
  /** OBS plays another virtual mixer now. */
  playsOwn: boolean
  /** The virtual mixer it is asked for by name, on its desk. */
  mixer?: string
  /** The virtual mixer OBS plays now, whose place it takes. */
  replaces?: string
  /** A service is live: OBS changes once that ends. */
  live?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** The sound in OBS changed: what is added, muted and hidden there, before it is. */
export function ObsSoundConfirm({
  source,
  own,
  playsOwn,
  mixer,
  replaces,
  live = false,
  onConfirm,
  onCancel,
}: ObsSoundConfirmProps) {
  const { t } = useTranslation('livestream')
  const say = (key: string, params?: Record<string, string>) =>
    t(`obsSettings.sound.confirm.${key}`, params)
  const muted = (own ?? [])
    .filter(({ mixer }) => source === 'church-hub' || !mixer)
    .map(({ name }) => name)
  const adds = !mixer
    ? say('addsMix')
    : replaces
      ? say('replaces', { name: mixer, other: replaces })
      : say('addsMixer', { name: mixer })
  const lines: { icon: LucideIcon; text: string }[] = [
    source === 'church-hub'
      ? { icon: Volume2, text: adds }
      : { icon: Cable, text: say('usesMixer') },
    ...(muted.length > 0
      ? [{ icon: VolumeX, text: say('mutes', { names: muted.join(', ') }) }]
      : []),
    ...(playsOwn ? [{ icon: EyeOff, text: say('hidesOwn') }] : []),
  ]
  return (
    <ConfirmModal
      isOpen
      title={mixer ? say('useTitle', { name: mixer }) : say('title')}
      message={mixer ? say('useMessage') : say('message')}
      confirmLabel={mixer ? say('use') : say('confirm')}
      cancelLabel={mixer ? undefined : say('cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testId="obs-sound-confirm"
    >
      <ul className="space-y-3 rounded-xl border border-line p-3 text-sm text-fg-body">
        {lines.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3">
            <Icon
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-fg-hint"
            />
            {text}
          </li>
        ))}
      </ul>
      {live && <p className="mt-3 text-sm text-fg-body">{say('later')}</p>}
    </ConfirmModal>
  )
}
