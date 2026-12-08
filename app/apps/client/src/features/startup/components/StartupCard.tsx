/**
 * The start-up status card as React draws it: the twin of index.html's
 * `#loading-content` on the web app's column, line for line and pixel for
 * pixel, so a page that starts a church (the sign-in, LoginPage) hands
 * over to the loading page with nothing moving. The e2e spec
 * web-loading-stable.spec.ts holds the two to the same box.
 */
export function StartupCard({ message }: { message: string }) {
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-line bg-panel p-4"
      data-testid="startup-card"
    >
      <div className="flex items-center gap-2.5">
        <div
          className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-hover border-t-primary motion-reduce:animate-none"
          aria-hidden
        />
        <div
          role="status"
          title={message}
          className="h-5 min-w-0 truncate text-sm font-medium text-fg"
        >
          {message}
        </div>
      </div>
      <div className="h-1 overflow-hidden rounded-sm bg-field" aria-hidden />
    </div>
  )
}
