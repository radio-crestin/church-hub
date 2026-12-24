import {
  type KnownSecrets,
  scrubSecrets,
  scrubSecretsIn,
} from '../../../../../server/src/service/analytics/scrubSecrets'

/**
 * The screen recording (rrweb events, posthog-js sends them uncompressed so
 * they reach before_send) with nothing that could point at a person, a church
 * or a way in. Its text and inputs come masked (postHogOptions.ts); rrweb
 * masks no attribute, so this does: what people read (a title, a label) and
 * record ids (`data-church-id`) are starred, addresses are emptied, the
 * page's address becomes its route. And
 * whatever PostHog's project settings ask for, no network request or console
 * message goes: every rrweb plugin event is dropped.
 */

/** Attributes people read: their text could be a name or an email. */
const TEXT_ATTRIBUTES = new Set([
  'title',
  'data-tooltip',
  'alt',
  'placeholder',
  'label',
  'value',
  'content',
  'summary',
  'abbr',
  'download',
  'data-value',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'aria-roledescription',
  'aria-placeholder',
  'aria-braillelabel',
  'aria-brailleroledescription',
])

/** A record's id in a data attribute (`data-church-id`, `data-link-id`): it points at a church or a person's record. */
const DATA_ID = /^data-(?:[\w-]+-)?id$/

/** Addresses: their path or query could carry an id, a church or a token. */
const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'srcset',
  'action',
  'formaction',
  'poster',
  'cite',
  'background',
  'xlink:href',
])

const EVENT_FULL_SNAPSHOT = 2
const EVENT_INCREMENTAL = 3
const EVENT_META = 4
const EVENT_CUSTOM = 5
/** rrweb plugins' events: rrweb/network@1 (requests), rrweb/console@1 (console). */
const EVENT_PLUGIN = 6
const SOURCE_MUTATION = 0

type Attributes = Record<string, unknown>

interface SerializedNode {
  attributes?: Attributes
  childNodes?: SerializedNode[]
  textContent?: string
  isStyle?: boolean
}

interface RecordedEvent {
  type: number
  data?: Record<string, unknown>
}

/** An address in CSS: `url(…)`, or `@import "…"`. */
const CSS_ADDRESS = /url\((['"]?)([^'"()]*)\1\)|@import ?(['"])([^'"]*)\3/g

/**
 * The page's styles, with every address in them scrubbed (rrweb makes them
 * absolute; one could carry a token); the rest is the app's own CSS, kept
 * whole so the replay looks right. Embedded data (fonts) stays.
 */
function scrubCss(css: string, known: KnownSecrets): string {
  return css.replace(
    CSS_ADDRESS,
    (address, quote = '', url = '', importQuote, imported) =>
      importQuote
        ? `@import ${importQuote}${scrubSecrets(imported, known)}${importQuote}`
        : url.startsWith('data:')
          ? address
          : `url(${quote}${scrubSecrets(url, known)}${quote})`,
  )
}

function maskAttribute(name: string, value: unknown, known: KnownSecrets) {
  if (typeof value !== 'string') return scrubSecretsIn(value, known)
  const key = name.toLowerCase()
  if (TEXT_ATTRIBUTES.has(key) || DATA_ID.test(key)) {
    return '*'.repeat(value.length)
  }
  // An in-page reference (an SVG icon's `#id`) stays for the replay, scrubbed
  // like any text (a `#t=…&g=…` fragment carries a link's secrets).
  if (URL_ATTRIBUTES.has(key)) {
    return value.startsWith('#') ? scrubSecrets(value, known) : ''
  }
  if (key === '_csstext') return scrubCss(value, known)
  return scrubSecrets(value, known)
}

function maskAttributes(attributes: Attributes, known: KnownSecrets) {
  return Object.fromEntries(
    Object.entries(attributes).map(([name, value]) => [
      name,
      maskAttribute(name, value, known),
    ]),
  )
}

function maskNode(node: SerializedNode, known: KnownSecrets): SerializedNode {
  const { attributes, childNodes, textContent, isStyle } = node
  return {
    ...node,
    ...(attributes && { attributes: maskAttributes(attributes, known) }),
    ...(childNodes && {
      childNodes: childNodes.map((child) => maskNode(child, known)),
    }),
    ...(typeof textContent === 'string' && {
      textContent: isStyle
        ? scrubCss(textContent, known)
        : scrubSecrets(textContent, known),
    }),
  }
}

/** Addresses in custom events (`href`, `$recording_started`'s `matchedUrl`): the page's route instead. */
const PAGE_KEYS = ['href', 'matchedUrl']

function withPage(payload: unknown, page: string): unknown {
  if (!payload || typeof payload !== 'object') return payload
  const addresses = PAGE_KEYS.filter((key) => key in payload)
  return {
    ...payload,
    ...Object.fromEntries(addresses.map((key) => [key, page])),
  }
}

type Added = { node: SerializedNode }
type Changed = { attributes: Attributes }

function maskMutation(data: Record<string, unknown>, known: KnownSecrets) {
  const adds = (data.adds ?? []) as Added[]
  const attributes = (data.attributes ?? []) as Changed[]
  return {
    ...scrubSecretsIn(data, known),
    adds: adds.map((add) => ({ ...add, node: maskNode(add.node, known) })),
    attributes: attributes.map((change) => ({
      ...change,
      attributes: maskAttributes(change.attributes, known),
    })),
  }
}

function maskEvent(
  event: RecordedEvent,
  page: string,
  known: KnownSecrets,
): RecordedEvent {
  const data = event.data ?? {}
  switch (event.type) {
    case EVENT_FULL_SNAPSHOT:
      return {
        ...event,
        data: { ...data, node: maskNode(data.node as SerializedNode, known) },
      }
    case EVENT_INCREMENTAL:
      return data.source === SOURCE_MUTATION
        ? { ...event, data: maskMutation(data, known) }
        : scrubSecretsIn(event, known)
    case EVENT_META:
      return { ...event, data: { ...data, href: page } }
    case EVENT_CUSTOM: {
      const payload = withPage(scrubSecretsIn(data.payload, known), page)
      return { ...event, data: { ...data, payload } }
    }
    default:
      return scrubSecretsIn(event, known)
  }
}

const isRecordedEvent = (value: unknown): value is RecordedEvent =>
  !!value && typeof value === 'object' && 'type' in value

/**
 * Whether the event may go once masked: never a plugin event, nor one
 * posthog-js compressed (it marks those with `cv`; compress_events: false
 * should prevent it), whose content cannot be checked.
 */
const mayGo = (event: unknown): event is RecordedEvent =>
  isRecordedEvent(event) && event.type !== EVENT_PLUGIN && !('cv' in event)

/** One recorded event, or posthog-js's batch of them; null when nothing in it may go. */
export function maskSnapshot(
  snapshot: unknown,
  page: string,
  known: KnownSecrets,
): unknown {
  if (Array.isArray(snapshot)) {
    const kept = snapshot
      .map((event) => maskSnapshot(event, page, known))
      .filter((event) => event !== null)
    return kept.length > 0 ? kept : null
  }
  return mayGo(snapshot) ? maskEvent(snapshot, page, known) : null
}
