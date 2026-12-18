import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { BuiltInMenuItemId } from '~/features/sidebar-config/types'
import { useSyncStatus } from '~/features/sync'
import { Button } from '~/ui/button'
import { ChurchStep } from './ChurchStep'
import { ChurchStepSave } from './ChurchStepSave'
import { CloudStep } from './CloudStep'
import { CloudStepNext } from './CloudStepNext'
import { DoneStep } from './DoneStep'
import { FeaturesStep } from './FeaturesStep'
import { OnboardingFooter } from './OnboardingFooter'
import { OnboardingProgress } from './OnboardingProgress'
import { WelcomeStep } from './WelcomeStep'
import { ONBOARDING_STEPS, type OnboardingStep } from '../constants'
import { useFinishOnboarding } from '../hooks/useFinishOnboarding'
import { useVisibleFeatures } from '../hooks/useVisibleFeatures'

/**
 * The first-run onboarding: language and theme, the pages to keep in the
 * side menu, signing in for cloud sync and naming the church (on the
 * church PC), then a summary. Without the sign-in there is no church to
 * name, so that step is passed over. Skip leaves everything as it is.
 */
export function OnboardingWizard() {
  const { t } = useTranslation('onboarding')
  const [stepIndex, setStepIndex] = useState(0)
  const visible = useVisibleFeatures()
  const [chosen, setChosen] = useState<Set<BuiltInMenuItemId> | null>(null)
  const finish = useFinishOnboarding()
  const signedIn = Boolean(useSyncStatus().data?.cloud)

  const step = ONBOARDING_STEPS[stepIndex]
  const selected = chosen ?? visible ?? new Set<BuiltInMenuItemId>()
  const isLast = stepIndex === ONBOARDING_STEPS.length - 1
  const goTo = (next: OnboardingStep) =>
    setStepIndex(ONBOARDING_STEPS.indexOf(next))
  /** The step `by` steps away, passing over the church's when not signed in. */
  const move = (by: 1 | -1) => {
    let next = stepIndex + by
    if (ONBOARDING_STEPS[next] === 'church' && !signedIn) next += by
    setStepIndex(next)
  }
  const goNext = () => move(1)

  const toggle = (id: BuiltInMenuItemId) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setChosen(next)
  }

  return (
    <div
      data-testid="onboarding"
      className="fixed inset-0 z-50 overflow-y-auto bg-app"
    >
      <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center gap-8 px-4 pt-10 sm:px-8 sm:pt-8">
        <OnboardingProgress step={step} />

        <div className="rounded-xl border border-line bg-panel p-6 sm:p-8">
          {step === 'welcome' && <WelcomeStep />}
          {step === 'features' && (
            <FeaturesStep selected={selected} onToggle={toggle} />
          )}
          {step === 'cloud' && (
            <CloudStep
              onSignedIn={() => goTo('church')}
              onLocalOnly={() => goTo('done')}
            />
          )}
          {step === 'church' && <ChurchStep onSaved={goNext} />}
          {step === 'done' && <DoneStep selected={selected} />}
        </div>

        <OnboardingFooter error={finish.isError ? t('saveError') : null}>
          <div className="flex items-center justify-between gap-3">
            {isLast ? (
              <span />
            ) : (
              <Button
                variant="ghost"
                onClick={() => finish.mutate(null)}
                disabled={finish.isPending}
              >
                {t('skip')}
              </Button>
            )}
            <div className="flex items-center gap-2">
              {stepIndex > 0 && (
                <Button
                  variant="outline"
                  onClick={() => move(-1)}
                  disabled={finish.isPending}
                >
                  {t('back')}
                </Button>
              )}
              {isLast ? (
                <Button
                  onClick={() => finish.mutate(selected)}
                  disabled={finish.isPending}
                >
                  {t('finish')}
                </Button>
              ) : step === 'cloud' ? (
                <CloudStepNext onNext={goNext} />
              ) : step === 'church' ? (
                <ChurchStepSave />
              ) : (
                <Button
                  onClick={goNext}
                  disabled={step === 'features' && !visible}
                >
                  {t('next')}
                </Button>
              )}
            </div>
          </div>
        </OnboardingFooter>
      </div>
    </div>
  )
}
