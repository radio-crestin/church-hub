---
description: Disconnect Church Hub from the console, or forget a saved one.
argument-hint: "[console id] [forget]"
---

# Disconnect

Arguments: $ARGUMENTS

1. `osc_list_devices` (or `get_active_device`): which console is connected.
2. `osc_disconnect_device` closes the connection but keeps the console saved; Church Hub connects to it again at the next start. To forget it too (the person said "forget" or "remove"), use `osc_remove_device` (or `device_remove`) instead: ask first.
3. Confirm the result. Disconnecting changes nothing on the console itself: the mix keeps running. It also resumes every parameter the operator had locked ("Manual until resumed").
