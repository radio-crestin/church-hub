import { homedir } from 'node:os'

/**
 * The person's home folder, whose Documents, Downloads and Desktop hold the
 * files they move between computers. `CHURCH_HUB_USER_HOME` stands in for
 * it in the e2e servers, so a spec never writes into a real home.
 */
export function userHome(): string {
  return process.env.CHURCH_HUB_USER_HOME || homedir()
}
