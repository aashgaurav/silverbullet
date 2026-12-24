---
name: React Native SVG selector adapter
description: Compatibility constraint when overriding domutils under css-select in the mobile app.
---

When upgrading `domutils` to 4.x beneath `css-select`, verify that the installed `react-native-svg` continues to pass its own complete css-select adapter. `domutils` 4 no longer exports `isTag`, so css-select's default adapter fails if it is used.

**Why:** `react-native-svg` currently supplies a custom adapter, making the scoped override work for this dependency path even though the default adapter is incompatible.

**How to apply:** Re-check the `react-native-svg` selector integration and run a selector smoke test whenever either package changes.
