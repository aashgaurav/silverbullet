---
name: Exercise modality compatibility
description: Historical exercise and set modality values that overlap workout setup formats.
---

Treat `amrap`, `emom`, `ladders`, and `for-time` as historical compatibility values only when reading old exercise or workout-set records. Normalize them at API and export boundaries so narrowed exercise contracts remain valid; never rewrite the separate workout setup type or its stored results.

**Why:** Older records can contain values that are still valid workout setup formats but are no longer valid exercise modalities. Exposing those values from exercise and set APIs breaks the current contract, while changing setup records would lose valid workout history.

**How to apply:** When changing exercise modality schemas or serializers, preserve compatibility normalization for historical exercise/set data and test that workout setup types remain unchanged.
