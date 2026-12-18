---
description: Show the saved consoles and whether one is connected.
---

# Console status

Call `osc_list_devices` (and `get_active_device` for the connection's state) and show a table: console id, name, type (X32, X Air, practice), IP, port, connected or not. If none is connected, suggest `osc-connect`.
