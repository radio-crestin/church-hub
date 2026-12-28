/** An element that holds others without taking part in the layout. */
export function createContentsBox(): HTMLElement {
  const box = document.createElement('div')
  box.className = 'contents'
  return box
}
