/** A playbook as an agent skill: its name, when to use it, and its instructions. */
export interface PlaybookSkill {
  name: string
  description: string
  body: string
}
