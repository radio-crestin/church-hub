import { Fragment, type ReactNode } from 'react'

/** The message's words, with `link` in each of its places. */
export function MessageText({
  pieces,
  link,
}: {
  pieces: string[]
  link: ReactNode
}) {
  return pieces.map((piece, i) => (
    // The pieces have no name but their place, and never change it.
    <Fragment key={i}>
      {i > 0 && link}
      {piece}
    </Fragment>
  ))
}
