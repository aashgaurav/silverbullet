---
name: Static-hold classification
description: Distinguish named hold variants from ambiguous rep-based movements in the exercise catalog.
---

Classify explicit static-hold names such as “Superman Hold” as timed, but do not infer that generic “Superman” is a hold. The existing workout archive logs generic Superman with reps.

Standalone L-sit and V-sit positions are static holds even when the catalog omits “hold”; exclude transitions, flutter kicks, pull-ups, and other dynamic variations.

Changing the classification list does not update existing shared exercise rows by itself. After reviewing the dry-run candidates, apply the guarded catalog update in development; it changes only audited shared exercises and leaves user-owned exercises and historical workout sets untouched.

**Why:** Generic movement names can refer to dynamic versions; changing their modality affects future logging even though historical sets remain untouched.

**How to apply:** Require clear hold wording, an inherently static named position, or a verified catalog definition. When the list changes, test it, review the dry-run count, apply the scoped database update, and verify representative exercise rows. Keep dynamic rep-based variants in their existing modality.
