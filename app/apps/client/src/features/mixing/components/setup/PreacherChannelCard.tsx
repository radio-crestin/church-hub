import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { NativeSelect } from '~/ui/select'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixingSafety } from '../../hooks/useMixingSafety'
import { savePreacherChannel } from '../../service/savePreacherChannel'
import { stripNumberLabel } from '../../utils/stripNumberLabel'

const NONE = 'none'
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
      pan: null,
      dcas: [],
      muteGroups: [],
    }))

  return (
    <SettingsSection
      testId="mixing-preacher-channel"
      title={t('setup.preacher.title')}
      description={t('setup.preacher.description')}
    >
      <div className="max-w-xs">
        <NativeSelect
          id="mixing-preacher-channel-select"
          value={String(safety?.preacherChannel ?? NONE)}
          disabled={!canSetup || !safety || save.isPending}
          onChange={(value) =>
            save.mutate(value === NONE ? null : Number(value))
          }
          options={[
            { value: NONE, label: t('setup.preacher.none') },
            ...channels.map((strip) => {
              const place = stripNumberLabel(strip, t)
              return {
                value: String(strip.number),
                label: strip.name ? `${strip.name} (${place})` : place,
              }
            }),
          ]}
        />
      </div>
    </SettingsSection>
  )
}
