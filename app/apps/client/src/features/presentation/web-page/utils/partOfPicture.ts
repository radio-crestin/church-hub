/** The page's picture inside its view: a canvas, or an <img> of JPEG frames. */
function pictureOf(view: HTMLElement) {
  const canvas = view.querySelector('canvas')
  const image = view.querySelector('img')
  const [width, height] = image
    ? [image.naturalWidth, image.naturalHeight]
    : [canvas?.width ?? 0, canvas?.height ?? 0]
  return width > 0 && height > 0 ? { width, height } : null
}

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
  const picture = pictureOf(view) ?? box
  const scale = Math.min(box.width / picture.width, box.height / picture.height)
  const width = picture.width * scale
  const height = picture.height * scale
  const x = (clientX - box.left - (box.width - width) / 2) / width
  const y = (clientY - box.top - (box.height - height) / 2) / height
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null
}
