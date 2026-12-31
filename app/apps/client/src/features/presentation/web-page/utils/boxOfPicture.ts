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
 * Where the page's picture lies in its view, which it fills as far as its
 * proportions let it, in pixels from the view's corner.
 */
export function boxOfPicture(view: HTMLElement) {
  const box = view.getBoundingClientRect()
  const picture = pictureOf(view) ?? box
  const scale = Math.min(box.width / picture.width, box.height / picture.height)
  const width = picture.width * scale
  const height = picture.height * scale
  return {
    left: (box.width - width) / 2,
    top: (box.height - height) / 2,
    width,
    height,
  }
}
