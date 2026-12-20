---
name: Static-hold classification
description: Distinguish named hold variants from ambiguous rep-based movements in the exercise catalog.
---

Classify explicit static-hold names such as “Superman Hold” as timed, but do not infer that generic “Superman” is a hold. The existing workout archive logs generic Superman with reps.

**Why:** Generic movement names can refer to dynamic versions; changing their modality affects future logging even though historical sets remain untouched.

**How to apply:** Require clear hold wording or a verified catalog definition for ambiguous exercise names. Keep dynamic rep-based variants in their existing modality.
