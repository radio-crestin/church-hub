import { createContext, useContext } from 'react'

/** Opens the panel's window that edits the message's text. */
export const EditMessageContext = createContext<() => void>(() => {})

export const useEditMessage = () => useContext(EditMessageContext)
