import { ArrowLeft } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  type AccessLinkInfo,
  AccessLinkResult,
  AccessLinkStep,
} from '~/features/access-links'
import { usePreviewScreen } from '~/features/presentation/hooks/usePreviewScreen'
import { useScreens } from '~/features/presentation/hooks/useScreens'
import {
  ScreenLinkResult,
  ScreenLinkStep,
  type SharedScreenInfo,
} from '~/features/shared-screens'
import { Button } from '~/ui/button/Button'
import { ShareFlowFooter } from './ShareFlowFooter'
import { ShareKindStep } from './ShareKindStep'
import { useShareKinds } from '../hooks/useShareKinds'
import type { ShareKind, ShareStart } from '../types'

type Step =
  | { name: 'kind' }
  | { name: ShareKind }
  | { name: 'screen-link'; link: SharedScreenInfo }
  | { name: 'access-link'; link: AccessLinkInfo }

interface ShareFlowProps {
  start: ShareStart
  titleId: string
  /** Header buttons for where the flow is now: pop out, close. */
  renderActions?: (now: ShareStart) => ReactNode
  /** Leads to the page with every link; none in a window of its own. */
  onShowAllLinks?: () => void
  /** Closes it, from a made link; none in a window of its own. */
  onDone?: () => void
}

function firstStep(start: ShareStart, kinds: ShareKind[]): Step {
  if (start.kind && kinds.includes(start.kind)) return { name: start.kind }
  return kinds.length === 1 && kinds[0] ? { name: kinds[0] } : { name: 'kind' }
}

/**
 * "Share", step by step: what to share (a screen live, or access to the
 * app as a user), then the screen, by its picture, or the user, then the
 * link with its QR code. Drawn in the share dialog and in its own window.
 */
export function ShareFlow({
  start,
  titleId,
  renderActions,
  onShowAllLinks,
  onDone,
}: ShareFlowProps) {
  const { t } = useTranslation('settings')
  const kinds = useShareKinds()
  const [step, setStep] = useState<Step>(() => firstStep(start, kinds))
  const { previewScreen } = usePreviewScreen()
  const { data: screens = [] } = useScreens()
  const [pickedScreen, setPickedScreen] = useState(start.screenId ?? null)
  const screenId = pickedScreen ?? previewScreen?.id ?? screens[0]?.id ?? null
  const screenName = (id: number) =>
    screens.find((screen) => screen.id === id)?.name ?? ''
  const heading = useHeadingFocus(step)

  const back = backFrom(step, kinds)
  const kindNow =
    step.name === 'access' || step.name === 'access-link'
      ? 'access'
      : step.name === 'kind'
        ? undefined
        : 'screen'
  const { title, description } = describeStep(step, t, screenName)

  return (
    <div className="flex flex-col">
      <header className="flex items-start gap-2 px-5 pt-4 pb-4">
        {back && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setStep(back)}
            aria-label={t('sections.sharing.back')}
            title={t('sections.sharing.back')}
            data-testid="share-back"
            className="-ml-2 shrink-0"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
          </Button>
        )}
        <div className="min-w-0 flex-1 pt-1">
          <h2
            id={titleId}
            ref={heading}
            tabIndex={-1}
            className="text-base font-semibold text-fg focus:outline-none"
          >
            {title}
          </h2>
          <p className="mt-1 text-sm text-fg-hint">{description}</p>
        </div>
        {renderActions && (
          <div className="-mr-2 flex shrink-0 gap-1">
            {renderActions({
              kind: kindNow,
              screenId: screenId ?? undefined,
              account: start.account,
            })}
          </div>
        )}
      </header>
      <div className="px-5 pb-5" data-testid={`share-step-${step.name}`}>
        {step.name === 'kind' && (
          <ShareKindStep kinds={kinds} onChoose={(name) => setStep({ name })} />
        )}
        {step.name === 'screen' && (
          <ScreenLinkStep
            screenId={screenId}
            onScreenChange={setPickedScreen}
            onCreated={(link) => setStep({ name: 'screen-link', link })}
          />
        )}
        {step.name === 'access' && (
          <AccessLinkStep
            account={start.account}
            onCreated={(link) => setStep({ name: 'access-link', link })}
          />
        )}
        {step.name === 'screen-link' && (
          <ScreenLinkResult
            link={step.link}
            screenName={screenName(step.link.screenId)}
          />
        )}
        {step.name === 'access-link' && <AccessLinkResult link={step.link} />}
      </div>
      <ShareFlowFooter
        made={step.name === 'screen-link' || step.name === 'access-link'}
        showsKinds={step.name === 'kind'}
        onAnother={() =>
          setStep(kindNow ? { name: kindNow } : { name: 'kind' })
        }
        onShowAllLinks={onShowAllLinks}
        onDone={onDone}
      />
    </div>
  )
}

/** Where "back" goes from a step; null on the first. */
function backFrom(step: Step, kinds: ShareKind[]): Step | null {
  if (step.name === 'screen-link') return { name: 'screen' }
  if (step.name === 'access-link') return { name: 'access' }
  if (step.name !== 'kind' && kinds.length > 1) return { name: 'kind' }
  return null
}

function describeStep(
  step: Step,
  t: (key: string, options?: Record<string, string>) => string,
  screenName: (id: number) => string,
) {
  const key = `sections.sharing.steps.${step.name}`
  const options =
    step.name === 'screen-link'
      ? { name: screenName(step.link.screenId) }
      : step.name === 'access-link'
        ? { name: step.link.userName }
        : undefined
  return {
    title: t(`${key}.title`, options),
    description: t(`${key}.description`, options),
  }
}

/** Moves the focus to the heading on every step after the first. */
function useHeadingFocus(step: Step) {
  const heading = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    heading.current?.focus()
  }, [step])
  return heading
}
