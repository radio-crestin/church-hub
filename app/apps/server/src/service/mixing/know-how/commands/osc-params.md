---
description: List the console's parameters with type, range and unit, filtered by section.
argument-hint: "[section] e.g. ch/01/eq, bus/1, dca, config/solo"
---

# List parameters

Arguments: $ARGUMENTS

1. `get_active_device`: is a console connected? If not, `osc-connect`.
2. `osc_list_parameters` with `section` (without a leading slash, e.g. `ch/01/eq`). Without a section it returns thousands of entries: ask for a section instead unless the person really wants all.
3. Show a table: address, description, type, range or enum labels, unit.
