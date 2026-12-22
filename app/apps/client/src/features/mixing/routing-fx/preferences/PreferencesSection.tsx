import { Settings2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { EmptyState } from '~/ui/page'
import { InitialiseConsole } from './InitialiseConsole'
import { PrefsGroup } from './PrefsGroup'
import { PREF_LABEL_KEYS } from './prefLabelKeys'
import { ReadOnlyValue } from './ReadOnlyValue'
import { UsbRecorder } from './UsbRecorder'
import { useConfirmedWrite } from './useConfirmedWrite'
import { ParamBits } from '../../components/detail/ParamBits'
import { ParamControl } from '../../components/detail/ParamControl'
import { ParamText } from '../../components/detail/ParamText'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { soloSourceLabel } from '../../utils/soloSourceLabel'
import { byAddress, useConsoleSection } from '../hooks/useConsoleSection'
import { useConsoleSectionWrite } from '../hooks/useConsoleSectionWrite'
import { ConsoleChoice } from '../routing/ConsoleChoice'

const SECTIONS = [
  'config/linkcfg',
  'config/solo',
  'config/amixenable',
  'config/amixlock',
  '-prefs',
  '-stat/tape',
] as const

/** The X Airs with a USB stick recorder (the XR18 has none: Church Hub records over USB). */
const HAS_RECORDER = new Set(['XR12', 'XR16'])

/** /-prefs/midiconfig's bits, lowest first, as X AIR Edit's Audio/Midi page sends them. */
const MIDI_BITS = [
  'dinRx',
  'dinTx',
  'dinOsc',
  'usbRx',
  'usbTx',
  'usbOsc',
  'passThru',
] as const

/** The setting each confirmation is about, by address (under `routingFx.preferences.confirm`). */
const CONFIRM_KEYS: Record<string, string> = {
  '/-prefs/clockrate': 'clockrate',
  '/-prefs/usbifcmode': 'usbifcmode',
  '/-prefs/name': 'name',
}

/**
 * Preferences: how the console links channel pairs, solos to the phones,
 * mixes automatically (automix groups X and Y), behaves at power on and
 * mutes, what its analyser measures, its MIDI ports, sample rate, USB
 * channels and network name. The sample rate, the USB channel count and the
 * name ask first: the first two drop the console's sound (and Church Hub's
 * USB recording), the name renames its Wi-Fi network. Its LAN and Wi-Fi
 * addresses stay shown only: a change would cut Church Hub off from the
 * console mid-change (the console's own setup does it). An XR12's or
 * XR16's USB recorder has its transport here, and Initialise resets the
 * console once its name is typed (Undo puts the mix back).
 */
export function PreferencesSection() {
  const { t } = useTranslation('mixing')
  const { status, canSetup, canControl } = useMixingConsole()
  const prefs = useConsoleSection(SECTIONS)
  const onWrite = useConsoleSectionWrite(SECTIONS)
  const confirmed = useConfirmedWrite(onWrite)

  if (status?.console?.kind !== 'xair') {
    return (
      <EmptyState
        icon={Settings2}
        title={t('routingFx.preferences.onlyXair')}
        panel
        testId="mixing-preferences-not-xair"
      />
    )
  }
  if (prefs.isError) {
    return (
      <MixingNotice testId="mixing-preferences-error">
        {t('detail.unavailable')}
      </MixingNotice>
    )
  }
  if (prefs.isLoading) {
    return (
      <p
        data-testid="mixing-preferences-reading"
        className="text-sm text-fg-hint"
      >
        {t('detail.loading')}
      </p>
    )
  }
  const disabled = !canSetup
  const control = (address: string) => {
    const info = byAddress(prefs.data, address)
    return (
      info && (
        <ParamControl
          key={address}
          info={info}
          disabled={disabled}
          onWrite={onWrite}
          label={t(`routingFx.preferences.${PREF_LABEL_KEYS[address]}`)}
        />
      )
    )
  }
  const choice = (address: string, options: [string, string][]) => {
    const info = byAddress(prefs.data, address)
    const key = PREF_LABEL_KEYS[address]
    return (
      info && (
        <div className="w-40 max-w-full">
          <ConsoleChoice
            info={info}
            options={options.map(([value, label]) => ({ value, label }))}
            label={t(`routingFx.preferences.${key}`)}
            showLabel
            help={t(`routingFx.preferences.${key}Help`)}
            disabled={disabled}
            onWrite={confirmed.ask}
          />
        </div>
      )
    )
  }
  const midi = byAddress(prefs.data, '/-prefs/midiconfig')
  const tape = byAddress(prefs.data, '/-stat/tape/state')
  const hasRecorder = HAS_RECORDER.has(status.console.model ?? '')
  const name = byAddress(prefs.data, '/-prefs/name')
  const confirmKey =
    confirmed.pending && CONFIRM_KEYS[confirmed.pending.info.address]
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
        {control('/config/linkcfg/preamp')}
        {control('/config/linkcfg/eq')}
        {control('/config/linkcfg/dyn')}
        {control('/config/linkcfg/fdrmute')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.solo')}
        description={t('routingFx.preferences.soloHelp')}
        testId="mixing-preferences-solo"
      >
        {soloSource && (
          <div className="w-64 max-w-full">
            <ConsoleChoice
              info={soloSource}
              options={soloSourceValues.map((value) => ({
                value,
                label: soloSourceLabel(value, t),
              }))}
              label={t('routingFx.preferences.soloSourceLabel')}
              showLabel
              help={t('routingFx.preferences.soloSourceHelp')}
              disabled={disabled}
              onWrite={onWrite}
            />
          </div>
        )}
        {control('/config/solo/level')}
        {control('/config/solo/sourcetrim')}
        {control('/config/solo/chmode')}
        {control('/config/solo/busmode')}
        {control('/config/solo/dim')}
        {control('/config/solo/dimatt')}
        {control('/config/solo/dimpfl')}
        {control('/config/solo/mono')}
        {control('/config/solo/mute')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.automix')}
        description={t('routingFx.preferences.automixHelp')}
        testId="mixing-preferences-automix"
      >
        {control('/config/amixenable/X')}
        {control('/config/amixlock/X')}
        {control('/config/amixenable/Y')}
        {control('/config/amixlock/Y')}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.console')}
        description={t('routingFx.preferences.consoleHelp')}
        testId="mixing-preferences-console"
      >
        {control('/-prefs/ponmute')}
        {control('/-prefs/hardmute')}
        {control('/-prefs/dcamute')}
        {control('/-prefs/playnext')}
        {control('/-prefs/rta/det')}
        {control('/-prefs/rta/decay')}
      </PrefsGroup>
      {midi && (
        <PrefsGroup
          title={t('routingFx.preferences.midi')}
          description={t('routingFx.preferences.midiHelp')}
          testId="mixing-preferences-midi"
        >
          <ParamBits
            info={midi}
            disabled={disabled}
            onWrite={onWrite}
            label={t('routingFx.preferences.midiPorts')}
            bitLabel={(bit) =>
              t(`routingFx.preferences.midiBit.${MIDI_BITS[bit]}`)
            }
          />
        </PrefsGroup>
      )}
      <PrefsGroup
        title={t('routingFx.preferences.audio')}
        description={t('routingFx.preferences.audioHelp')}
        testId="mixing-preferences-audio"
      >
        {choice('/-prefs/clockrate', [
          ['48K', '48 kHz'],
          ['44K1', '44.1 kHz'],
        ])}
        {choice('/-prefs/usbifcmode', [
          ['18x18', '18 × 18'],
          ['2x2', '2 × 2'],
        ])}
      </PrefsGroup>
      <PrefsGroup
        title={t('routingFx.preferences.network')}
        description={t('routingFx.preferences.networkHelp')}
        testId="mixing-preferences-network"
      >
        {name && (
          <div className="w-40 max-w-full">
            <ParamText
              info={name}
              disabled={disabled}
              onWrite={confirmed.ask}
              label={t('routingFx.preferences.mixerName')}
            />
          </div>
        )}
        <ReadOnlyValue
          label={t('routingFx.preferences.address')}
          value={status.console.host}
          testId="mixing-preferences-address"
        />
      </PrefsGroup>
      {hasRecorder && tape && (
        <PrefsGroup
          title={t('routingFx.preferences.recorder.title')}
          description={t('routingFx.preferences.recorder.help')}
          testId="mixing-preferences-recorder"
        >
          <UsbRecorder
            state={tape}
            file={byAddress(prefs.data, '/-stat/tape/file')}
            elapsed={byAddress(prefs.data, '/-stat/tape/etime')}
            disabled={!canControl}
            onWrite={onWrite}
          />
        </PrefsGroup>
      )}
      <PrefsGroup
        title={t('routingFx.preferences.initialise.group')}
        description={t('routingFx.preferences.initialise.help')}
        testId="mixing-preferences-reset"
      >
        <InitialiseConsole
          mixerName={status.console.name ?? ''}
          disabled={disabled}
        />
      </PrefsGroup>
      <ConfirmModal
        isOpen={!!confirmKey}
        title={t(`routingFx.preferences.confirm.${confirmKey}Title`)}
        message={t(`routingFx.preferences.confirm.${confirmKey}Message`)}
        confirmLabel={t('routingFx.preferences.confirm.change')}
        onConfirm={confirmed.confirm}
        onCancel={confirmed.cancel}
        testId="mixing-preferences-confirm"
      />
    </div>
  )
}
