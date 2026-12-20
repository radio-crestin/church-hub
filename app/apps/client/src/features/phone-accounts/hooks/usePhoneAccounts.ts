import { useState } from 'react'

import { currentPhoneAccount } from '../service/currentPhoneAccount'
import { leavePhoneAccount } from '../service/leavePhoneAccount'
import { listPhoneAccounts } from '../service/phoneAccountStore'
import { signOutPhoneAccount } from '../service/signOutPhoneAccount'
import { startOnStartScreen } from '../service/startOnStartScreen'
import { switchPhoneAccount } from '../service/switchPhoneAccount'
import type { PhoneAccount } from '../types'

/** The chooser's accounts, and what it does with them. */
export type PhoneAccounts = ReturnType<typeof usePhoneAccounts>

/**
 * The accounts this phone remembers, the one it connects to now, and what
 * the chooser does with them: open one, sign out of one, add another
 * (`add`: in place where the start screen shows; else it opens on it).
 */
export function usePhoneAccounts(add = () => leavePhoneAccount('connect')) {
  const [accounts, setAccounts] = useState(listPhoneAccounts)
  const current = currentPhoneAccount()

  const signOut = (account: PhoneAccount) => {
    if (signOutPhoneAccount(account)) startOnStartScreen()
    else setAccounts(listPhoneAccounts())
  }

  return {
    accounts,
    currentId: current?.id ?? null,
    pick: switchPhoneAccount,
    signOut,
    add,
  }
}
