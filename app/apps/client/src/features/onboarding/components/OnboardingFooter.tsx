import type { ReactNode } from 'react'

interface OnboardingFooterProps {
  children: ReactNode
  error: string | null
}

/**
 * The onboarding's Skip / Back / Continue row. It sits under the step card and
 * pins to the window's bottom edge when the step is taller than the window,
 * so the buttons never scroll out of reach; the step scrolls behind it.
 */
export function OnboardingFooter({ children, error }: OnboardingFooterProps) {
  return (
    <div className="sticky bottom-0 -mt-4 space-y-3 bg-app pt-4 pb-10 sm:pb-8">
      {children}
      {error && (
        <p role="alert" className="text-center text-sm font-medium text-fg">
          {error}
        </p>
      )}
    </div>
  )
}
