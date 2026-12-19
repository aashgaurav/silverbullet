---
name: Expo Go OAuth limits
description: Why browser-based OAuth return-to-app flows cannot be validated in Expo Go.
---

Browser-based OAuth providers redirect back to an app-specific URI scheme. Expo Go cannot customize its installed scheme for a project, so the OAuth browser may not return to the app even when the sign-in button and Expo workflow work correctly. Expo's authentication guide requires a development build for OAuth testing.

**Why:** Repeated Clerk Google OAuth tests stayed on the hosted Clerk page in Expo Go despite a valid scheme in app configuration and an explicit redirect URL.

**How to apply:** Separate Expo Go UI/startup validation from OAuth callback validation. Test browser OAuth with an installed development build and its configured app scheme; do not add native projects or change the managed workflow unless the user approves that scope.
