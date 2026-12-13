import { SignInButtons } from '../sign-in/SignInButtons'

/** What a step needs a sign-in for, and the ways to it (back on this dialog). */
export function SignInPrompt({ why }: { why: string }) {
  return (
    <div
      className="space-y-3 rounded-xl border border-line p-4"
      data-testid="join-sign-in"
    >
      <p className="text-sm text-fg-body">{why}</p>
      <SignInButtons start={{ add: true }} testId="join-sign-in-button" />
    </div>
  )
}
