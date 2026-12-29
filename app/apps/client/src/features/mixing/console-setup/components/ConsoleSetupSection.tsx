import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { Button } from '~/ui/button'
import { PlanOptions } from './PlanOptions'
import { SetupChanges } from './SetupChanges'
import { SetupLayout } from './SetupLayout'
import { SetupNotes } from './SetupNotes'
import { SetupStatusLine } from './SetupStatusLine'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingNotice } from '../../components/MixingNotice'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { useConsoleSetup } from '../hooks/useConsoleSetup'
import { useSetupActions } from '../hooks/useSetupActions'
import type { PlanChoices } from '../types'
import { setupErrorText } from '../utils/setupErrorText'

const VIEWS = ['changes', 'layout'] as const
type View = (typeof VIEWS)[number]

const DEFAULT_CHOICES: PlanChoices = {
  reorder: false,
  subgroups: true,
  processing: 'keep',
  tempoBpm: null,
}

/**
 * Settings › Mixing › Console setup: the whole console planned from the stage, reviewed
 * as a layout and as every change it writes (the risky strips first), then
 * applied by a person in one undoable step. An agent's plan waits here for
 * that person's yes.
 */
export function ConsoleSetupSection() {
  const { t } = useTranslation('mixing')
  const { canSetup, canControl, isConnected, status } = useMixingConsole()
  const setup = useConsoleSetup()
  const actions = useSetupActions()
  const [choices, setChoices] = useState(DEFAULT_CHOICES)
  const [view, setView] = useState<View>('changes')
  const x32 = status?.console?.kind !== 'xair'
  const busy =
    actions.plan.isPending || actions.apply.isPending || actions.undo.isPending
  const failed = (['plan', 'apply', 'undo'] as const).find(
    (action) => actions[action].error !== null,
  )
  /** Starting an action clears an earlier one's error. */
  const clearErrors = () => {
    for (const action of Object.values(actions)) action.reset()
  }

  const planNow = () => {
    clearErrors()
    actions.plan.mutate({
      processing: choices.processing,
      ...(x32 && { reorder: choices.reorder, subgroups: choices.subgroups }),
      ...(choices.tempoBpm && { tempoBpm: choices.tempoBpm }),
    })
  }
  const current = setup.data

  return (
    <div className="flex flex-col gap-3" data-testid="mixing-console-setup">
      <SettingsSection
        title={t('consoleSetup.options.title')}
        actions={
          <Button
            variant={current ? 'secondary' : 'primary'}
            className="h-11 md:h-9"
            disabled={!canSetup || !isConnected || busy}
            onClick={planNow}
            data-testid="mixing-console-setup-plan"
          >
            {actions.plan.isPending
              ? t('consoleSetup.planning')
              : current
                ? t('consoleSetup.planAgain')
                : t('consoleSetup.plan')}
          </Button>
        }
      >
        <PlanOptions
          value={choices}
          x32={x32}
          disabled={!canSetup || busy}
          onChange={setChoices}
        />
      </SettingsSection>
      {!isConnected && (
        <MixingNotice testId="mixing-console-setup-offline">
          {t('consoleSetup.offline')}
        </MixingNotice>
      )}
      {failed && (
        <MixingNotice testId="mixing-console-setup-error">
          {setupErrorText(failed, actions[failed].error, t)}
        </MixingNotice>
      )}
      {setup.isError && <MixingNotice>{t('consoleSetup.failed')}</MixingNotice>}
      {current && (
        <section
          className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4 sm:p-5"
          aria-label={t('consoleSetup.review')}
        >
          <SetupNotes
            warnings={current.plan.warnings}
            manualSteps={current.plan.manualSteps}
          />
          <SegmentedTabs
            label={t('consoleSetup.review')}
            options={VIEWS}
            value={view}
            onChange={setView}
            optionLabel={(v) =>
              v === 'changes'
                ? t('consoleSetup.changes', { count: current.diff.count })
                : t('consoleSetup.layout')
            }
            testId="mixing-console-setup-view"
          />
          {view === 'changes' ? (
            <SetupChanges setup={current} />
          ) : (
            <SetupLayout plan={current.plan} />
          )}
          <SetupStatusLine
            setup={current}
            canControl={canControl}
            isConnected={isConnected}
            busy={busy}
            pending={
              actions.apply.isPending
                ? 'apply'
                : actions.undo.isPending
                  ? 'undo'
                  : null
            }
            onApply={() => {
              clearErrors()
              actions.apply.mutate({ setupId: current.id })
            }}
            onUndo={() => {
              clearErrors()
              actions.undo.mutate({ setupId: current.id })
            }}
          />
        </section>
      )}
    </div>
  )
}
