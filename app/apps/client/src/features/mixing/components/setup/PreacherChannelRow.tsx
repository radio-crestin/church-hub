import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { NativeSelect } from '~/ui/select'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useMixingSafety } from '../../hooks/useMixingSafety'
import { savePreacherChannel } from '../../service/savePreacherChannel'
import { stripNumberLabel } from '../../utils/stripNumberLabel'

const ID = 'mixing-preacher-channel-select'
const NONE = 'none'
/** An X32's channels, when the mixer hasn't been read. */
const CHANNEL_COUNT = 32

/** Which channel is the preacher's, in one row: automation and agents never mute it or turn it down. */
export function PreacherChannelRow({ canSetup }: { canSetup: boolean }) {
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
    }))

  return (
    <SettingsSection testId="mixing-preacher-channel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor={ID} className="block text-sm font-medium text-fg">
            {t('setup.preacher.title')}
          </label>
          <p id={`${ID}-hint`} className="mt-0.5 text-xs text-fg-hint">
            {t('setup.preacher.description')}
          </p>
        </div>
        <div className="w-56 max-w-full max-sm:w-full">
          <NativeSelect
            id={ID}
            aria-describedby={`${ID}-hint`}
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
      </div>
    </SettingsSection>
  )
}
