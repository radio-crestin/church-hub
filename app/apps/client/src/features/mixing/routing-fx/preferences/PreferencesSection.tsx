import { useTranslation } from 'react-i18next'

import { PrefsGroup } from './PrefsGroup'
import { ReadOnlyValue } from './ReadOnlyValue'
import { ParamControl } from '../../components/detail/ParamControl'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { MixParamInfo } from '../../types'
import { byAddress, useConsoleSection } from '../hooks/useConsoleSection'
import { useConsoleSectionWrite } from '../hooks/useConsoleSectionWrite'
import { ConsoleChoice } from '../routing/ConsoleChoice'

const SECTIONS = [
  'config/linkcfg',
  'config/solo',
  'config/amixenable',
  'config/amixlock',
  '-prefs',
] as const

/** Solo bus sources (`/config/solo/source`) with a name of their own; the rest are said as the console says them. */
const SOLO_SOURCE_KEYS: Record<string, string> = {
  OFF: 'off',
  LR: 'lr',
  LRPFL: 'lrPfl',
  LRAFL: 'lrAfl',
  AUX: 'aux',
  U1718: 'usb',
}

/**
 * Preferences: how the console links channel pairs, solos to the phones,
 * mixes automatically (automix groups X and Y), behaves at power on and
 * mutes, and what its analyser measures. The sample rate and the USB
 * interface's channel count are shown, not changed: either change drops the
 * console's audio and Church Hub's USB recording and monitoring with it.
 * The network is shown too, never changed: a change would cut Church Hub
 * off from the console mid-change (X AIR Edit or the console's own setup
 * does it). The analyser's decay (`/-prefs/rta/decay`) waits on a read of a
 * real XR18 to know its type, so it isn't here yet.
 */
export function PreferencesSection() {
  const { t } = useTranslation('mixing')
  const { status, canControl } = useMixingConsole()
  const prefs = useConsoleSection(SECTIONS)
  const onWrite = useConsoleSectionWrite(SECTIONS)

  if (status?.console?.kind !== 'xair') {
    return (
      <MixingNotice testId="mixing-preferences-not-xair">
        {t('routingFx.preferences.onlyXair')}
      </MixingNotice>
    )
  }
  if (prefs.isError) {
    return (
      <MixingNotice testId="mixing-preferences-error">
        {t('detail.unavailable')}
      </MixingNotice>
    )
  }
  const disabled = !canControl || prefs.isLoading
  const control = (address: string, labelKey: string) => {
    const info = byAddress(prefs.data, address)
    return (
      info && (
        <ParamControl
          key={address}
          info={info}
          disabled={disabled}
          onWrite={onWrite}
          label={t(`routingFx.preferences.${labelKey}`)}
        />
      )
    )
  }
  const text = (info: MixParamInfo | undefined) =>
    info?.value === null || info?.value === undefined ? '' : String(info.value)
  const soloSource = byAddress(prefs.data, '/config/solo/source')
  const soloSourceValues =
    soloSource?.type.kind === 'enum' ? soloSource.type.values : []

  return (
    <div data-testid="mixing-preferences" className="flex flex-col gap-4">
      <PrefsGroup
        title={t('routingFx.preferences.link')}
        description={t('routingFx.preferences.linkHelp')}
        testId="mixing-preferences-link"
      >
        {control('/config/linkcfg/preamp', 'linkPreamp')}
        {control('/config/linkcfg/eq', 'linkEq')}
        {control('/config/linkcfg/dyn', 'linkDyn')}
        {control('/config/linkcfg/fdrmute', 'linkFader')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.solo')}
        description={t('routingFx.preferences.soloHelp')}
        testId="mixing-preferences-solo"
      >
        {soloSource && (
          <div className="w-44">
            <ConsoleChoice
              info={soloSource}
              options={soloSourceValues.map((value) => ({
                value,
                label: SOLO_SOURCE_KEYS[value]
                  ? t(
                      `routingFx.preferences.soloSource.${SOLO_SOURCE_KEYS[value]}`,
                    )
                  : value
                      .replace(/^Bus(\d)(\d)$/, 'Bus $1-$2')
                      .replace(/^Bus(\d)$/, 'Bus $1'),
              }))}
              label={t('routingFx.preferences.soloSourceLabel')}
              showLabel
              help={t('routingFx.preferences.soloSourceHelp')}
              disabled={disabled}
              onWrite={onWrite}
            />
          </div>
        )}
        {control('/config/solo/level', 'soloLevel')}
        {control('/config/solo/sourcetrim', 'soloTrim')}
        {control('/config/solo/chmode', 'soloChannels')}
        {control('/config/solo/busmode', 'soloBuses')}
        {control('/config/solo/dim', 'dim')}
        {control('/config/solo/dimatt', 'dimAmount')}
        {control('/config/solo/dimpfl', 'dimPfl')}
        {control('/config/solo/mono', 'mono')}
        {control('/config/solo/mute', 'soloMute')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.automix')}
        description={t('routingFx.preferences.automixHelp')}
        testId="mixing-preferences-automix"
      >
        {control('/config/amixenable/X', 'automixX')}
        {control('/config/amixlock/X', 'automixXLock')}
        {control('/config/amixenable/Y', 'automixY')}
        {control('/config/amixlock/Y', 'automixYLock')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.console')}
        description={t('routingFx.preferences.consoleHelp')}
        testId="mixing-preferences-console"
      >
        {control('/-prefs/ponmute', 'powerOnMute')}
        {control('/-prefs/hardmute', 'hardMute')}
        {control('/-prefs/dcamute', 'dcaMute')}
        {control('/-prefs/playnext', 'playNext')}
        {control('/-prefs/rta/det', 'rtaDetector')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.audio')}
        description={t('routingFx.preferences.audioHelp')}
        testId="mixing-preferences-audio"
      >
        <ReadOnlyValue
          label={t('routingFx.preferences.sampleRate')}
          value={text(byAddress(prefs.data, '/-prefs/clockrate')).replace(
            /^(\d+)K(\d?)$/,
            (_, khz: string, tenth: string) =>
              `${khz}${tenth ? `.${tenth}` : ''} kHz`,
          )}
          testId="mixing-preferences-clockrate"
        />
        <ReadOnlyValue
          label={t('routingFx.preferences.usbChannels')}
          value={text(byAddress(prefs.data, '/-prefs/usbifcmode'))}
          testId="mixing-preferences-usbifcmode"
        />
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.network')}
        description={t('routingFx.preferences.networkHelp')}
        testId="mixing-preferences-network"
      >
        <ReadOnlyValue
          label={t('routingFx.preferences.mixerName')}
          value={
            text(byAddress(prefs.data, '/-prefs/name')) ||
            (status.console.name ?? '')
          }
          testId="mixing-preferences-name"
        />
        <ReadOnlyValue
          label={t('routingFx.preferences.address')}
          value={status.console.host}
          testId="mixing-preferences-address"
        />
      </PrefsGroup>
    </div>
  )
}
