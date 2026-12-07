/**
 * Where a popover opened from `anchor` must be portalled: into the modal
 * dialog holding the anchor, if any, since a modal dialog sits in the browser's
 * top layer and leaves everything outside it hidden and inert; the body otherwise.
 */
export function portalTargetFor(anchor: Element | null): Element {
  return anchor?.closest('dialog') ?? document.body
}
