import { boxOfPicture } from './boxOfPicture'

/**
 * Where a point of the window is on the page, as parts of its width and
 * height; null beside the picture, which keeps its proportions in `view`.
 */
export function partOfPicture(
  view: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  const box = view.getBoundingClientRect()
  const picture = boxOfPicture(view)
  const x = (clientX - box.left - picture.left) / picture.width
  const y = (clientY - box.top - picture.top) / picture.height
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null
}
