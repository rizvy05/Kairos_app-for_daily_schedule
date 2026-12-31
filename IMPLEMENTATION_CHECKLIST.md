# KAIROS implementation checklist

## Included in this package
- [x] Curated Golden Hour, Forest, Deep Sea and Mulberry light/dark themes.
- [x] Persistent System / Light / Dark appearance mode and appearance studio.
- [x] Shared themed UI components and five primary tabs.
- [x] Dashboard, calendar/events, tasks, projects, goals, focus timer/history and habits.
- [x] Reminders, analytics, profile and settings screens.
- [x] Notification preferences and test-notification action.
- [x] Local backup, restore and reset workflows.
- [x] WCAG AA theme contrast script (136 palette pairings pass).
- [x] Route wrappers for existing feature screens and settings destinations.
- [x] Focus Shield active screen: full-screen slide transition, large countdown, seconds toggle, and break-aware remaining-time display.

## Still required before production release
- [ ] Implement the native Kotlin Expo Focus Shield module (the JS bridge/UI currently has no native implementation in this package).
- [ ] Build and install an Android development client; test installed-app discovery, accessibility permission, overlay permission, blocking, break limits, reboot recovery and completion flow on physical devices.
- [ ] Install dependencies and run `npm run typecheck` in a network-enabled environment.
- [ ] Run `npx expo prebuild --platform android --no-install`, inspect manifest/autolinking, and run `npx expo export --platform android`.
- [ ] Test notifications, backup/restore, data reset, theme persistence and all navigation paths on Android.
- [ ] Review accessibility, localization, privacy disclosures and store-release requirements.

Native Focus Shield blocking is not implemented or verified in this deliverable.
