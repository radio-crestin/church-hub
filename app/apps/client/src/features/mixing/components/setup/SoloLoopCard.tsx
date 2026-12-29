import { CircleCheck, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { NativeSelect } from '~/ui/select'
import { SoloLoopProblemText } from './SoloLoopProblemText'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useSavedConsoles } from '../../hooks/useSavedConsoles'
import { useSoloLoop } from '../../hooks/useSoloLoop'
import { fixSoloLoop } from '../../service/fixSoloLoop'
import { saveSoloLoop } from '../../service/saveSoloLoop'
import { stripNumberLabel } from '../../utils/stripNumberLabel'

const NONE = 'none'

/**
 * Settings › Mixing › Devices › Solo loop: the console's Phones out cabled back into
 * one or two of its inputs, so Listen hears whatever is soloed. Says whether
 * it is safe (muted, in no mix, hearing its input) and where the computer
 * hears it, and makes it safe in one undoable change.
 */
export function SoloLoopCard({ canSetup }: { canSetup: boolean }) {
  const { t } = useTranslation('mixing')
  const { status, mix } = useMixingConsole()
  const connected = status?.state === 'connected'
  const saved = useSavedConsoles().data?.consoles.find((c) => c.active)
  const { data: report } = useSoloLoop(connected)
  const save = useMixingMutation(saveSoloLoop, 'consoles')
  const fix = useMixingMutation(fixSoloLoop)
  const channels = report?.loop?.channels ?? saved?.soloLoop?.channels ?? []
  const [left, right] = [channels[0], channels[1]]

  const choose = (side: 0 | 1, value: string) => {
    if (!saved) return
    const next: (number | undefined)[] = [left, right]
    next[side] = value === NONE ? undefined : Number(value)
    const picked = [
      ...new Set(next.filter((c): c is number => c !== undefined)),
    ]
    save.mutate({
      console: saved,
      soloLoop:
        picked.length > 0 ? { ...saved.soloLoop, channels: picked } : null,
    })
  }

  const options = [
    { value: NONE, label: t('setup.soloLoop.none') },
    ...(mix?.channels ?? []).map((strip) => {
      const place = stripNumberLabel(strip, t)
      return {
        value: String(strip.number),
        label: strip.name ? `${strip.name} (${place})` : place,
      }
    }),
  ]
  const fixes = report?.problems.filter((p) => p.fix) ?? []

  return (
    <SettingsSection
      testId="mixing-solo-loop"
      title={t('setup.soloLoop.title')}
      description={t('setup.soloLoop.description')}
    >
      {!connected || !saved ? (
        <p className="text-sm text-fg-hint">
          {t('setup.soloLoop.connectFirst')}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid max-w-md gap-3 sm:grid-cols-2">
            {([0, 1] as const).map((side) => (
              <label key={side} className="flex flex-col gap-1">
                <span className="text-xs font-medium text-fg-label">
                  {t(
                    side === 0 ? 'setup.soloLoop.left' : 'setup.soloLoop.right',
                  )}
                </span>
                <NativeSelect
                  id={`mixing-solo-loop-${side === 0 ? 'left' : 'right'}`}
                  testId={`mixing-solo-loop-${side === 0 ? 'left' : 'right'}`}
                  value={String((side === 0 ? left : right) ?? NONE)}
                  disabled={!canSetup || save.isPending}
                  onChange={(value) => choose(side, value)}
                  options={options}
                />
              </label>
            ))}
          </div>
          {report?.loop && (
            <div
              className="flex flex-col gap-2"
              data-testid="mixing-solo-loop-status"
            >
              {report.safe && report.usbSends.length > 0 && (
                <p className="flex items-center gap-2 text-sm text-fg">
                  <CircleCheck
                    strokeWidth={1.75}
                    className="h-4 w-4 shrink-0 text-ok"
                  />
                  {t('setup.soloLoop.safe', {
                    usb: report.usbSends.join(', '),
                  })}
                </p>
              )}
              {report.usbSends.length === 0 && (
                <p className="flex items-start gap-2 text-sm text-fg">
                  <TriangleAlert
                    strokeWidth={1.75}
                    className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
                  />
                  {t('setup.soloLoop.deaf')}
                </p>
              )}
              {report.problems.length > 0 && (
                <ul
                  className="flex flex-col gap-1.5"
                  data-testid="mixing-solo-loop-problems"
                >
                  {report.problems.map((problem) => (
                    <li
                      key={`${problem.channel}-${problem.kind}-${problem.send?.what ?? ''}`}
                      data-severity={problem.severity}
                      className={`flex items-start gap-2 text-sm ${problem.severity === 'danger' ? 'font-medium text-fg' : 'text-fg-body'}`}
                    >
                      <TriangleAlert
                        strokeWidth={1.75}
                        className="mt-0.5 h-4 w-4 shrink-0 text-fg-label"
                      />
                      <SoloLoopProblemText problem={problem} />
                    </li>
                  ))}
                </ul>
              )}
              {fixes.length > 0 && (
                <div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="pointer-coarse:min-h-11"
                    disabled={!canSetup || fix.isPending}
                    onClick={() => fix.mutate(fixes)}
                    data-testid="mixing-solo-loop-fix"
                  >
                    {t('setup.soloLoop.fix')}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </SettingsSection>
  )
}
