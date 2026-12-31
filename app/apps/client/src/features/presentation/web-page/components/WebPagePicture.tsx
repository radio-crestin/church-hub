import { WebPageView } from './WebPageView'

/** An open page's live picture, only to look at. */
export function WebPagePicture({ pageId }: { pageId: string }) {
  return (
    <div
      data-testid="web-page-picture"
      className="relative aspect-video w-full overflow-hidden rounded-lg shadow-[0_0_0_1px_var(--color-line)]"
    >
      <WebPageView pageId={pageId} session={pageId} isWhole />
    </div>
  )
}
