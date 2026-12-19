/** Where a new playbook starts in the editor. */
export const NEW_PLAYBOOK_TEMPLATE = `---
name: my-playbook
title: My playbook
description: One line on what this playbook does.
equipment:
  - The console, connected in Church Hub
estimated-time: 10 min
---

What the agent should know for the whole run: the goal, rules, what not to touch.

## Steps

### 1. First step
**Mixer:** console
**Agent:** What the agent does.
**User:** What you must do (leave this line out when the agent works alone).

### 2. Wrap up
**Agent:** Summarize what was done and what is left.
`
