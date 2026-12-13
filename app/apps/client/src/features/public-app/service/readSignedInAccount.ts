import { resumeWebSignIn } from './webSession'
import { fetchMemberChurches } from './webSignIn'

/** The account this browser is signed in with, and the churches it opens as a member. */
export interface SignedInAccount {
  email: string
  churchIds: string[]
}

/** This browser's account (its kept sign-in); null when it isn't signed in. */
export async function readSignedInAccount(): Promise<SignedInAccount | null> {
  if (!(await resumeWebSignIn())) return null
  const page = await fetchMemberChurches()
  return {
    email: page.email,
    churchIds: page.churches
      .filter((church) => church.access === 'member')
      .map((church) => church.churchId),
  }
}
