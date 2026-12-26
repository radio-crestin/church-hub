import { drawnDataUrl } from './drawnDataUrl'
import { FEEDBACK_UI_ATTRIBUTE } from '../utils/feedbackUi'

const XHTML = 'http://www.w3.org/1999/xhtml'
const NEVER_DRAWN = new Set([
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'NOSCRIPT',
  'TEMPLATE',
  'AUDIO',
])
/** Table parts size their columns together: only whole cells are left empty. */
const TABLE_PARTS = new Set(['THEAD', 'TBODY', 'TFOOT', 'TR', 'COLGROUP'])

interface ClonePageOptions {
  /** How many picture pixels one CSS pixel gets. */
  scale: number
  pause: () => Promise<void> | undefined
}

/**
 * A copy of the page as it looks now, ready to be drawn in a picture: what
 * the DOM alone doesn't say (scrolling, typed text, video frames, canvases)
 * is written into it. Everything outside the window is left as an empty box
 * of the same size, so a list of thousands costs only what is seen of it.
 * It reads the page and changes nothing on it; built in a document of its
 * own, nothing in it loads or runs.
 */
export async function clonePage({ scale, pause }: ClonePageOptions) {
  const inert = document.implementation.createHTMLDocument('')
  const pictures: Promise<void>[] = []

  const isOutside = (rect: DOMRect) =>
    rect.bottom < 0 ||
    rect.right < 0 ||
    rect.top > window.innerHeight ||
    rect.left > window.innerWidth

  /** Keeps an element's place without its content. */
  const holdPlace = (element: HTMLElement, copy: HTMLElement) => {
    copy.style.boxSizing = 'border-box'
    copy.style.width = `${element.offsetWidth}px`
    copy.style.height = `${element.offsetHeight}px`
    copy.style.minWidth = copy.style.maxWidth = copy.style.width
    copy.style.minHeight = copy.style.maxHeight = copy.style.height
  }

  /** An `<img>` in the place of an image, a video or a canvas, with what it shows. */
  const clonePicture = (
    element: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  ) => {
    const copy = inert.createElement('img')
    for (const name of ['class', 'style', 'id']) {
      const value = element.getAttribute(name)
      if (value !== null) copy.setAttribute(name, value)
    }
    holdPlace(element, copy)
    const [width, height] =
      element instanceof HTMLImageElement
        ? [element.naturalWidth, element.naturalHeight]
        : element instanceof HTMLVideoElement
          ? [element.videoWidth, element.videoHeight]
          : [element.width, element.height]
    const box = { width: element.offsetWidth, height: element.offsetHeight }
    pictures.push(
      drawnDataUrl({ source: element, width, height }, box, scale).then(
        (url) => {
          if (url) copy.src = url
          else copy.style.visibility = 'hidden'
        },
      ),
    )
    return copy
  }

  /** `url(…)` in an element's own style, such as a slide's background photo. */
  const embedBackground = (element: HTMLElement, copy: HTMLElement) => {
    const style = copy.getAttribute('style')
    const url =
      style && /url\(\s*(?:"([^"]+)"|'([^']+)'|([^"')\s]+))\s*\)/.exec(style)
    if (!url) return
    const address = url[1] ?? url[2] ?? url[3]
    if (address.startsWith('data:') || address.startsWith('#')) return
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.src = address
    const box = { width: element.offsetWidth, height: element.offsetHeight }
    pictures.push(
      image
        .decode()
        .then(() =>
          drawnDataUrl(
            {
              source: image,
              width: image.naturalWidth,
              height: image.naturalHeight,
            },
            box,
            scale,
          ),
        )
        // A picture that can't be read leaves its place empty.
        .catch(() => null)
        .then((data) => {
          copy.style.backgroundImage = data ? `url(${data})` : 'none'
        }),
    )
  }

  /** What is typed, chosen or ticked, which the attributes don't follow. */
  const copyFieldState = (element: Element, copy: Element) => {
    if (element instanceof HTMLInputElement) {
      if (element.type === 'checkbox' || element.type === 'radio') {
        copy.toggleAttribute('checked', element.checked)
      } else if (element.type === 'password') {
        copy.setAttribute('value', '•'.repeat(element.value.length))
      } else if (element.type !== 'file') {
        copy.setAttribute('value', element.value)
      }
    } else if (element instanceof HTMLTextAreaElement) {
      copy.textContent = element.value
    } else if (element instanceof HTMLOptionElement) {
      copy.toggleAttribute('selected', element.selected)
    }
  }

  /** How far a sticky element has moved from its place in the scrolled content. */
  const stickyShift = (element: HTMLElement, rect: DOMRect) => {
    const { position, inset } = element.style
    element.style.position = 'relative'
    element.style.inset = 'auto'
    const natural = element.getBoundingClientRect()
    element.style.position = position
    element.style.inset = inset
    return { x: rect.left - natural.left, y: rect.top - natural.top }
  }

  const shift = (element: Element, copy: Element, x: number, y: number) => {
    if (!(copy instanceof HTMLElement || copy instanceof SVGElement)) return
    const { translate } = getComputedStyle(element)
    const [ownX, ownY = '0px'] =
      !translate || translate === 'none' ? ['0px'] : translate.split(' ')
    copy.style.translate = `calc(${ownX} + ${x}px) calc(${ownY} + ${y}px)`
  }

  /** Draws a scrolled element's content where it is scrolled to: a picture can't scroll. */
  const applyScroll = (
    element: Element,
    copy: HTMLElement,
    copies: Map<Element, Element>,
  ) => {
    copy.style.overflow = 'hidden'
    const { scrollLeft, scrollTop } = element
    if (!scrollLeft && !scrollTop) return
    for (const child of element.children) {
      const childCopy = copies.get(child)
      if (childCopy) shift(child, childCopy, -scrollLeft, -scrollTop)
    }
  }

  const cloneNode = async (
    node: Node,
    isInScrolled: boolean,
  ): Promise<Node | null> => {
    if (node instanceof Text) return inert.createTextNode(node.data)
    if (!(node instanceof Element)) return null
    if (NEVER_DRAWN.has(node.tagName.toUpperCase())) return null
    if (node.hasAttribute(FEEDBACK_UI_ATTRIBUTE)) return null
    await pause()

    const rect = node.getBoundingClientRect()
    const isHtml = node instanceof HTMLElement
    if (
      node instanceof HTMLImageElement ||
      node instanceof HTMLVideoElement ||
      node instanceof HTMLCanvasElement
    ) {
      return clonePicture(node)
    }
    if (node instanceof HTMLIFrameElement) {
      // Another page: its place, not its content.
      const place = inert.createElement('div')
      place.className = node.className
      holdPlace(node, place)
      return place
    }

    const copy = inert.importNode(node, false)
    copyFieldState(node, copy)
    const isEmptyBox = rect.width === 0 && rect.height === 0
    if (isEmptyBox && getComputedStyle(node).display === 'none') return copy
    if (
      isHtml &&
      !isEmptyBox &&
      isOutside(rect) &&
      !TABLE_PARTS.has(node.tagName)
    ) {
      holdPlace(node, copy as HTMLElement)
      return copy
    }
    if (isHtml) embedBackground(node, copy as HTMLElement)
    if (node instanceof HTMLTextAreaElement) return copy

    const isScroller =
      isHtml &&
      (node.scrollHeight > node.clientHeight ||
        node.scrollWidth > node.clientWidth) &&
      /auto|scroll/.test(getComputedStyle(node).overflow)
    const isScrolled =
      isInScrolled ||
      (isScroller && (node.scrollTop > 0 || node.scrollLeft > 0))
    const copies = new Map<Element, Element>()
    for (const child of node.childNodes) {
      const childCopy = await cloneNode(child, isScrolled)
      if (!childCopy) continue
      copy.appendChild(childCopy)
      if (child instanceof Element) copies.set(child, childCopy as Element)
    }
    if (isScroller) applyScroll(node, copy as HTMLElement, copies)
    if (
      isInScrolled &&
      isHtml &&
      getComputedStyle(node).position === 'sticky'
    ) {
      const { x, y } = stickyShift(node, rect)
      if (x || y) shift(node, copy, x, y)
    }
    return copy
  }

  const body = (await cloneNode(document.body, false)) as HTMLBodyElement
  await Promise.all(pictures)
  const html = inert.createElementNS(XHTML, 'html') as HTMLHtmlElement
  for (const { name, value } of document.documentElement.attributes) {
    html.setAttribute(name, value)
  }
  html.append(body)
  return html
}
