import { useTranslation } from 'react-i18next'

import { Select } from '~/ui/select'
import { SetupCard } from './SetupCard'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixingSafety } from '../../hooks/useMixingSafety'
import { savePreacherChannel } from '../../service/savePreacherChannel'
import { stripNumberLabel } from '../../utils/stripNumberLabel'

/** An X32's channels, when the mixer hasn't been read. */
const CHANNEL_COUNT = 32

/** The preacher's channel: automation and the assistant never mute it or turn it down. */
export function PreacherChannelCard({ canSetup }: { canSetup: boolean }) {
  const { t } = useTranslation('mixing')
  const { mix } = useMixingConsole()
  const { data: safety } = useMixingSafety()
  const save = useMixingMutation(savePreacherChannel)
  const channels =
    mix?.channels ??
    Array.from({ length: CHANNEL_COUNT }, (_, i) => ({
      kind: 'channel' as const,
      number: i + 1,
      name: '',
      id: `ch/${i + 1}`,
      color: '',
      on: true,
      level: 0,
    }))

  return (
    <SetupCard
      testId="mixing-preacher-channel"
      title={t('setup.preacher.title')}
      description={t('setup.preacher.description')}
    >
      <div className="max-w-xs">
        <Select
          id="mixing-preacher-channel-select"
          aria-label={t('setup.preacher.title')}
          value={safety?.preacherChannel ?? null}
          placeholder={t('setup.preacher.none')}
          disabled={!canSetup || !safety || save.isPending}
          onChange={(channel) => save.mutate(channel)}
          onClear={() => save.mutate(null)}
          options={channels.map((strip) => {
            const place = stripNumberLabel(strip, t)
            return {
              value: strip.number,
              label: strip.name ? `${strip.name} (${place})` : place,
            }
          })}
        />
      </div>
    </SetupCard>
  )
}
