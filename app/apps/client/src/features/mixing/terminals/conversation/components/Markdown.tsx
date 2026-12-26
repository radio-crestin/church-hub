import ReactMarkdown, {
  type Components,
  defaultUrlTransform,
  type UrlTransform,
} from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { AgentLink } from './AgentLink'
import { withBrowserAddresses } from '../../utils/agentAddress'

/** Each Markdown element in the app's type and tokens; links open outside, code in the terminal's font. */
const COMPONENTS: Components = {
  p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
  a: ({ children, href }) => <AgentLink href={href}>{children}</AgentLink>,
  ul: ({ children }) => <ul className="my-2 list-disc pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal pl-5">{children}</ol>,
  li: ({ children }) => <li className="my-0.5">{children}</li>,
  h1: ({ children }) => (
    <h3 className="mt-3 mb-1 text-base font-semibold text-fg">{children}</h3>
  ),
  h2: ({ children }) => (
    <h3 className="mt-3 mb-1 text-base font-semibold text-fg">{children}</h3>
  ),
  h3: ({ children }) => (
    <h4 className="mt-3 mb-1 text-sm font-semibold text-fg">{children}</h4>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-line-strong pl-3 text-fg-label">
      {children}
    </blockquote>
  ),
  code: ({ children, className }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="rounded bg-field px-1 py-0.5 font-mono text-[0.9em] text-fg">
        {children}
      </code>
    ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-lg bg-field p-3 font-mono text-[13px] leading-5 text-fg">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line px-2 py-1 text-left font-medium text-fg">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-line px-2 py-1">{children}</td>
  ),
}

/** A link's target reaches AgentLink as written, which says what may open; the rest as react-markdown cleans it. */
const targets: UrlTransform = (url, key) =>
  key === 'href' ? url : defaultUrlTransform(url)

/**
 * An agent's words as Markdown (GitHub's flavour: lists, tables, code).
 * React elements only: any HTML it writes shows as text, never runs.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={COMPONENTS}
      urlTransform={targets}
    >
      {withBrowserAddresses(text)}
    </ReactMarkdown>
  )
}
