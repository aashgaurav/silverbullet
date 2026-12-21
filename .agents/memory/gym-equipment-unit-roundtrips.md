---
name: Gym equipment unit round-trips
description: Preserve canonical equipment weights when forms display rounded values in another unit.
---

When an equipment editor displays a rounded value in the user's selected unit, submitting an unchanged field must preserve its exact saved kilogram value. Convert to kilograms only when the user changes the displayed value.

**Why:** Converting a rounded pounds value back to kilograms can otherwise change the inventory slightly even when the user edits an unrelated profile field.

**How to apply:** Keep the original kilogram value with the edit draft, compare the entered value to the rounded display value, and preserve the original when they match.
